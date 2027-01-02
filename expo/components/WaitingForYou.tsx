import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { Text } from "@/components/ui/Text";
import { track } from "@/lib/analytics";
import { addDays, dayKey, shortDate, timeLabel } from "@/lib/dates";
import { WAITING_SHOWN, type FriendRequest, type WaitingItem } from "@/lib/home-waiting";
import { useT } from "@/lib/i18n";
import type { Translate } from "@/lib/i18n-core";
import { cn } from "@/lib/utils";

type Plan = Extract<WaitingItem, { kind: "vote" }>["plan"];

/** A plan's day and time as Home says it: "Fri 12 – Sun 14 Mar" or "Sat 16 Jan, 20:00". */
function planWhen(t: Translate, plan: Plan): string {
  if (!plan.date) return t("Date to be decided");
  const days = plan.endDate && plan.endDate > plan.date ? `${shortDate(plan.date)} – ${shortDate(plan.endDate)}` : shortDate(plan.date);
  return plan.time ? `${days}, ${timeLabel(plan.time)}` : days;
}

/** The line under a waiting item's name. */
export function waitingLine(t: Translate, item: WaitingItem, today: Date = new Date()): string {
  if (item.kind === "friend") return t("Friend request.");
  const { plan } = item;
  const name = plan.organizerName ?? t("A friend");
  if (item.kind === "vote" && plan.pollVoted) {
    // Voted on some questions; the rest are still open.
    const left = plan.pollMissing?.length ?? 0;
    const state = left === 1 ? t("1 question left to vote on.") : t("{n} questions left to vote on.", { n: left });
    if (!plan.pollDeadline) return state;
    if (plan.pollDeadline === dayKey(today)) return `${state} ${t("Closes today.")}`;
    if (plan.pollDeadline === dayKey(addDays(today, 1))) return `${state} ${t("Closes tomorrow.")}`;
    return `${state} ${t("Closes {day}.", { day: shortDate(plan.pollDeadline) })}`;
  }
  if (item.kind === "vote" && plan.isMine) {
    // My own poll: nobody else is asking.
    if (!plan.pollDeadline) return t("You haven't voted yet.");
    if (plan.pollDeadline === dayKey(today)) return t("You haven't voted yet. Closes today.");
    if (plan.pollDeadline === dayKey(addDays(today, 1))) return t("You haven't voted yet. Closes tomorrow.");
    return t("You haven't voted yet. Closes {day}.", { day: shortDate(plan.pollDeadline) });
  }
  if (item.kind === "vote") {
    if (!plan.pollDeadline) return t("{name} wants your vote.", { name });
    if (plan.pollDeadline === dayKey(today)) return t("{name} wants your vote. Closes today.", { name });
    if (plan.pollDeadline === dayKey(addDays(today, 1))) return t("{name} wants your vote. Closes tomorrow.", { name });
    return t("{name} wants your vote. Closes {day}.", { name, day: shortDate(plan.pollDeadline) });
  }
  if (item.kind === "pick") {
    if (!item.closed) return t("Everyone has voted.");
    return plan.pollPeopleCount === undefined
      ? t("Voting closed.")
      : t("Voting closed. {n} of {m} voted.", { n: plan.pollVotedCount ?? 0, m: plan.pollPeopleCount });
  }
  return item.afterPoll && plan.date
    ? t("The date is set: {when}.", { when: planWhen(t, plan) })
    : t("{name} invited you. {when}.", { name, when: planWhen(t, plan) });
}

/** A button on the lime block: dark for the main answer, pale for the other. */
function BlockButton({ children, label, pale, className, onPress }: { children: string; label: string; pale?: boolean; className?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={cn(
        "min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-inset py-stack active:opacity-80",
        pale ? "bg-white/50" : "bg-ink",
        className,
      )}
    >
      <Text className={cn("text-center font-display text-[15px] leading-[20px]", pale ? "text-ink" : "text-white")}>{children}</Text>
    </Pressable>
  );
}

/**
 * Home's one place for everything that waits for the person: votes, winners to pick, invitations and friend
 * requests, on the lime paper under the next plan. Three show; "Show all" opens the rest in place. The screen
 * takes an answered item out of `items` at once, so its row leaves without waiting for the server.
 */
export function WaitingForYou({
  items,
  onAnswer,
  onFriend,
}: {
  items: WaitingItem[];
  onAnswer: (plan: Plan, status: "confirmed" | "declined") => void;
  onFriend: (request: FriendRequest, accept: boolean) => void;
}) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, WAITING_SHOWN);

  return (
    <View className="mt-group rounded-hero bg-lime p-margin">
      <View className="flex-row items-center gap-item">
        <Text accessibilityRole="header" accessibilityLabel={`${t("Waiting for you")}, ${items.length}`} className="flex-1 font-display text-[17px] leading-[22px] text-ink">
          {t("Waiting for you")}
        </Text>
        <View accessible={false} importantForAccessibility="no-hide-descendants" className="min-h-[26px] min-w-[26px] items-center justify-center rounded-full bg-ink px-[7px]">
          <Text className="font-display text-[13px] leading-[18px] text-white">{items.length}</Text>
        </View>
      </View>
      {shown.map((item, at) => {
        const line = waitingLine(t, item);
        const title = item.kind === "friend" ? item.request.from.name : item.plan.title;
        const open = () => router.push(item.kind === "friend" ? `/person/${item.request.from.userId}` : `/plan/${item.plan.id}`);
        const words = (
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${line}`} onPress={open} className="min-h-[44px] min-w-[140px] flex-1 flex-row items-center gap-item active:opacity-60">
            {item.kind === "friend" ? <Avatar person={item.request.from} size={36} /> : null}
            <View className="flex-1">
              <Text className="font-display text-[17px] leading-[22px] text-ink">{title}</Text>
              <Text className="text-[13px] leading-[18px] text-ink">{line}</Text>
            </View>
          </Pressable>
        );
        return (
          <View key={item.key} className={cn("pt-item", at > 0 && "mt-item border-t border-ink/15")}>
            {item.kind === "vote" || item.kind === "pick" ? (
              // The button moves under the words when large text leaves no room beside them.
              <View className="flex-row flex-wrap items-center gap-item">
                {words}
                {item.kind === "vote" ? (
                  <BlockButton
                    label={t("Vote on {title}", { title })}
                    onPress={() => {
                      track("home_action_done", { action: "vote" });
                      router.push(`/vote/${item.plan.id}`);
                    }}
                  >
                    {t("Vote")}
                  </BlockButton>
                ) : (
                  <BlockButton
                    label={t("Pick winners for {title}", { title })}
                    onPress={() => {
                      track("home_action_done", { action: "pick_winners" });
                      router.push(`/pick/${item.plan.id}`);
                    }}
                  >
                    {t("Pick winners")}
                  </BlockButton>
                )}
              </View>
            ) : (
              <View>
                {words}
                <View className="mt-stack flex-row gap-stack">
                  {item.kind === "answer" ? (
                    <>
                      <BlockButton className="flex-1" label={t("Going to {title}", { title })} onPress={() => onAnswer(item.plan, "confirmed")}>
                        {t("Going")}
                      </BlockButton>
                      <BlockButton className="flex-1" pale label={t("Can't go to {title}", { title })} onPress={() => onAnswer(item.plan, "declined")}>
                        {t("Can't go")}
                      </BlockButton>
                    </>
                  ) : (
                    <>
                      <BlockButton className="flex-1" label={t("Accept {name}'s friend request", { name: title })} onPress={() => onFriend(item.request, true)}>
                        {t("Accept")}
                      </BlockButton>
                      <BlockButton className="flex-1" pale label={t("Decline {name}'s friend request", { name: title })} onPress={() => onFriend(item.request, false)}>
                        {t("Decline")}
                      </BlockButton>
                    </>
                  )}
                </View>
              </View>
            )}
          </View>
        );
      })}
      {items.length > shown.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll(true)}
          className="mt-item min-h-[44px] items-center justify-center border-t border-ink/15 pt-stack active:opacity-60"
        >
          <Text className="text-center font-display text-[15px] leading-[20px] text-ink">{t("Show all {n}", { n: items.length })}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
