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

type Item = ListActivityOutput["items"][number];

/** What happened, in one line. A kind this version does not know gets a general line. */
function describe(item: Item): string {
  const who = item.actor?.name ?? "Someone";
  const plan = item.planTitle ?? "a plan";
  const group = item.groupName ?? "a group";
  switch (item.type) {
    case "invitation":
      return `${who} invited you to ${plan}`;
    case "comment":
      return `${who} commented on ${plan}`;
    case "mention":
      return `${who} mentioned you in ${plan}`;
    case "rsvp_accepted":
    case "rsvp_confirmed":
      return `${who} is going to ${plan}`;
    case "rsvp_declined":
      return `${who} can't make it to ${plan}`;
    case "rsvp_maybe":
      return `${who} might come to ${plan}`;
    case "rsvp_nudge":
      return `${who} is waiting for your reply to ${plan}`;
    case "date_confirmed":
      return `${who} set the date for ${plan}`;
    case "what_confirmed":
      return `${who} decided what you're doing for ${plan}`;
    case "group_invite":
      return `${who} invited you to ${group}`;
    case "group_message":
      return `${who} sent a message in ${group}`;
    case "friend_request":
      return `${who} sent you a friend request`;
    case "friend_accepted":
      return `${who} accepted your friend request`;
    default:
      return item.planTitle ? `News about ${plan}` : item.groupName ? `News about ${group}` : `News from ${who}`;
  }
}

export default function ActivityScreen() {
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
    if (item.planId) router.push(`/plan/${item.planId}`);
    else if (item.groupId) router.push(`/group/${item.groupId}`);
    else if (item.actor) router.push(`/person/${item.actor.userId}`);
  };

  const answer = async (item: Item, accept: boolean) => {
    const before = data;
    if (!before || !item.groupId) return;
    setData({ items: before.items.map((i) => (i.id === item.id ? { ...i, isRead: true } : i)) });
    try {
      await respondToGroupInvitation({ id: item.groupId, accept });
      toast.show({ message: accept ? `You joined ${item.groupName ?? "the group"}` : "Invitation declined" });
    } catch {
      setData(before);
      toast.show({ message: "That didn't go through. Try again." });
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
          <LoadFailed what="your notifications" onRetry={() => void reload()} />
        ) : undefined
      }
      ListEmptyComponent={
        data ? (
          <View className="mt-group items-start gap-item">
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              Invitations, replies and comments on your plans will show up here.
            </Text>
            <Button onPress={() => router.push("/create")}>Make a plan</Button>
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
                  Join
                </Button>
                <Button className="flex-1" variant="tinted" onPress={() => void answer(item, false)}>
                  Decline
                </Button>
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}
