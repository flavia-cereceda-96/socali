import { router } from "expo-router";
import { useEffect } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { listActivity, markActivityRead, respondToGroupInvitation, type ListActivityOutput } from "@/lib/api.gen";
import { setUnreadActivity } from "@/lib/badges";
import { timeAgo } from "@/lib/dates";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";
import { t, useT } from "@/lib/i18n";

type Item = ListActivityOutput["items"][number];

const VOTE_MESSAGES = ["date_poll_invite", "vote_nudge", "poll_closing", "poll_closing_tomorrow"];

/** What happened, in one line. A kind this version does not know gets a general line. */
function describe(item: Item): string {
  const who = item.actor?.name ?? t("Someone");
  const plan = item.planTitle ?? t("a plan");
  const group = item.groupName ?? t("a group");
  switch (item.type) {
    case "invitation":
      return t("{who} invited you to {plan}", { who, plan });
    case "comment":
      return t("{who} commented on {plan}", { who, plan });
    case "mention":
      return t("{who} mentioned you in {plan}", { who, plan });
    case "rsvp_accepted":
    case "rsvp_confirmed":
      return t("{who} is going to {plan}", { who, plan });
    case "rsvp_declined":
      return t("{who} can't make it to {plan}", { who, plan });
    case "rsvp_maybe":
      return t("{who} might come to {plan}", { who, plan });
    case "date_poll_invite":
      return t("{who} wants your vote on {plan}", { who, plan });
    case "vote_nudge":
      return t("{who} is waiting for your vote on {plan}", { who, plan });
    case "poll_closing_tomorrow":
      return t("Voting for {plan} closes tomorrow", { plan });
    case "plan_set":
      return t("{plan} is set. Are you going?", { plan });
    case "rsvp_nudge":
      return t("{who} is waiting for your reply to {plan}", { who, plan });
    case "reply_reminder":
      return t("{plan} is in 2 days. Let {who} know if you can make it.", { who, plan });
    case "date_confirmed":
      return t("{who} set the date for {plan}", { who, plan });
    case "time_confirmed":
      return t("{who} set the time for {plan}", { who, plan });
    case "what_confirmed":
      return t("{who} decided what you're doing for {plan}", { who, plan });
    case "group_invite":
      return t("{who} invited you to {group}", { who, group });
    case "group_message":
      return t("{who} sent a message in {group}", { who, group });
    case "event_reminder":
      return t("{plan} is today", { plan });
    case "poll_closing":
      return t("Voting for {plan} closes today", { plan });
    case "week_ahead":
      return t("You have plans coming up this week. Don't forget!");
    case "friend_request":
      return t("{who} sent you a friend request", { who });
    case "calendar_request":
      return t("{who} wants to share calendars with you", { who });
    case "calendar_accepted":
      return t("You and {who} now share calendars", { who });
    case "friend_accepted":
      return t("{who} accepted your friend request", { who });
    default:
      return item.planTitle ? t("News about {plan}", { plan }) : item.groupName ? t("News about {group}", { group }) : t("News from {who}", { who });
  }
}

export default function ActivityScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { data, setData, failed, loading, reload } = useLoad("activity", listActivity);

  // Seeing the list reads it; group invitations stay until they are answered.
  const unreadCount = data?.items.filter((i) => !i.isRead && i.type !== "group_invite").length ?? 0;
  useEffect(() => {
    if (!data) return;
    setUnreadActivity(data.items.filter((i) => !i.isRead && i.type === "group_invite").length);
    if (unreadCount > 0) void markActivityRead().catch(() => undefined);
  }, [data, unreadCount]);

  const open = (item: Item) => {
    if (item.type === "week_ahead") router.push("/calendar");
    // A message that asks for a vote opens the vote; the vote screen sends on to the plan when voting is over.
    else if (item.planId && VOTE_MESSAGES.includes(item.type)) router.push(`/vote/${item.planId}`);
    else if (item.planId) router.push(`/plan/${item.planId}`);
    else if (item.groupId) router.push(`/group/${item.groupId}`);
    else if (item.actor) router.push(`/person/${item.actor.userId}`);
  };

  const answer = async (item: Item, accept: boolean) => {
    const before = data;
    if (!before || !item.groupId) return;
    setData({ items: before.items.map((i) => (i.id === item.id ? { ...i, isRead: true } : i)) });
    try {
      await respondToGroupInvitation({ id: item.groupId, accept });
      toast.show({ message: accept ? t("You joined {name} 🎉", { name: item.groupName ?? t("the group") }) : t("Invitation declined") });
    } catch {
      setData(before);
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      className="flex-1 bg-background"
      data={data?.items ?? []}
      keyExtractor={(item) => item.id}
      contentContainerStyle={[
        readable,
        { paddingHorizontal: space.margin, paddingTop: space.stack, paddingBottom: insets.bottom + space.group },
      ]}
      ListHeaderComponent={
        loading && !data ? (
          <RowsSkeleton />
        ) : failed && !data ? (
          <LoadFailed what={t("your notifications")} onRetry={() => void reload()} />
        ) : undefined
      }
      ListEmptyComponent={
        data ? (
          <View className="mt-group items-start gap-item">
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              {t("Invitations, replies and comments on your plans will show up here.")}
            </Text>
            <Button onPress={() => router.push("/create")}>{t("Make a plan")}</Button>
          </View>
        ) : undefined
      }
      renderItem={({ item }) => {
        const waiting = item.type === "group_invite" && !item.isRead;
        return (
          <View className="py-stack">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={describe(item)}
              onPress={() => open(item)}
              className="min-h-[52px] flex-row items-center gap-item active:opacity-60"
            >
              <Avatar person={item.actor ?? { name: "Cali", avatarUrl: null }} />
              <View className="flex-1">
                <Text className={cn("text-[17px] leading-[22px]", !item.isRead && "font-strong")}>{describe(item)}</Text>
                {item.commentText ? (
                  <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={2}>
                    "{item.commentText}"
                  </Text>
                ) : null}
              </View>
              <Text className="text-[13px] leading-[18px] text-muted-foreground">{timeAgo(item.createdAt)}</Text>
            </Pressable>
            {waiting ? (
              <View className="mt-stack flex-row gap-stack">
                <Button className="flex-1" onPress={() => void answer(item, true)}>
                  {t("Join")}
                </Button>
                <Button className="flex-1" variant="tinted" onPress={() => void answer(item, false)}>
                  {t("Decline")}
                </Button>
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}
