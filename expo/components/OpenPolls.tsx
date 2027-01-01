import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { addDays, dayKey, shortDate } from "@/lib/dates";
import { WAITING_SHOWN, type OpenPoll } from "@/lib/home-waiting";
import { useT } from "@/lib/i18n";
import type { Translate } from "@/lib/i18n-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** The line under an open poll's name: where the vote stands for the person, and when it closes. */
export function openPollLine(t: Translate, { plan, closed }: OpenPoll, today: Date = new Date()): string {
  if (closed) {
    return plan.isMine
      ? t("Voting is closed.")
      : t("Voting is closed. {organiser} is picking the plan.", { organiser: plan.organizerName ?? t("A friend") });
  }
  // The organiser sees how far the vote is; a friend sees that their own vote is in.
  const state =
    plan.isMine && plan.pollPeopleCount !== undefined
      ? t("{n} of {m} voted.", { n: plan.pollVotedCount ?? 0, m: plan.pollPeopleCount })
      : plan.pollVoted
        ? t("You voted.")
        : t("Voting is open.");
  if (!plan.pollDeadline) return state;
  if (plan.pollDeadline === dayKey(today)) return `${state} ${t("Closes today.")}`;
  if (plan.pollDeadline === dayKey(addDays(today, 1))) return `${state} ${t("Closes tomorrow.")}`;
  return `${state} ${t("Closes {day}.", { day: shortDate(plan.pollDeadline) })}`;
}

/**
 * Home's look at the polls still running, right under "Waiting for you": each opens the plan with the votes so
 * far, where the person can change their own vote until voting closes. Three show; "Show all" opens the rest.
 */
export function OpenPolls({ polls }: { polls: OpenPoll[] }) {
  const t = useT();
  const colors = useThemeColors();
  const [all, setAll] = useState(false);
  if (polls.length === 0) return null;
  const shown = all ? polls : polls.slice(0, WAITING_SHOWN);

  return (
    <View className="mt-group rounded-hero bg-secondary p-margin">
      <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
        {t("Open polls")}
      </Text>
      {shown.map((poll, at) => {
        const line = openPollLine(t, poll);
        return (
          <Pressable
            key={poll.key}
            accessibilityRole="button"
            accessibilityLabel={`${poll.plan.title}. ${line}`}
            accessibilityHint={t("Shows the votes so far")}
            onPress={() => router.push(`/plan/${poll.plan.id}`)}
            className={cn("min-h-[44px] flex-row items-center gap-item pt-item active:opacity-60", at > 0 && "mt-item border-t border-border")}
          >
            <View className="flex-1">
              <Text className="font-display text-[17px] leading-[22px]">{poll.plan.title}</Text>
              <Text className="text-[13px] leading-[18px] text-muted-foreground">{line}</Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={colors.mutedForeground} />
          </Pressable>
        );
      })}
      {polls.length > shown.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll(true)}
          className="mt-item min-h-[44px] items-center justify-center border-t border-border pt-stack active:opacity-60"
        >
          <Text className="text-center font-display text-[15px] leading-[20px]">{t("Show all {n}", { n: polls.length })}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
