import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { HeaderActions } from "@/components/native";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  blockPerson,
  getPerson,
  removeFriend,
  respondToFriendRequest,
  sendFriendRequest,
  UNKNOWN_ENUM_VALUE,
} from "@/lib/api.gen";
import { confirm } from "@/lib/confirm";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";

export default function PersonScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, setData, failed, loading, reload } = useLoad(`person-${id}`, () => getPerson({ id }));
  const name = data?.person.name ?? "this person";

  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      toast.show({ message: done });
      await reload();
    } catch {
      toast.show({ message: "That didn't go through. Try again." });
    }
  };

  const block = async () => {
    if (!(await confirm(`Block ${name}?`, "Their profile and everything they post is hidden from you. You can unblock them in Settings.", "Block"))) return;
    try {
      await blockPerson({ userId: id });
      toast.show({ message: `${name} is blocked` });
      router.back();
    } catch {
      toast.show({ message: "That didn't go through. Try again." });
    }
  };

  const unfriend = async () => {
    if (!(await confirm(`Remove ${name} from your friends?`, "You can send a new friend request later.", "Remove"))) return;
    await act(() => removeFriend({ id }), "Friend removed");
  };

  const relation = data?.relation;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      className="flex-1 bg-background"
      contentContainerStyle={[
        readable,
        { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
      ]}
    >
      {data && relation !== "self" ? (
        <HeaderActions
          actions={[
            {
              icon: "ellipsis.circle",
              label: "More",
              menu: [
                ...(relation === "friends" ? [{ label: "Remove friend", onPress: () => void unfriend() }] : []),
                {
                  label: "Report",
                  icon: "flag" as const,
                  onPress: () =>
                    router.push({ pathname: "/report", params: { type: "profile", id, authorId: id, name } }),
                },
                { label: "Block", destructive: true, onPress: () => void block() },
              ],
            },
          ]}
        />
      ) : null}

      {loading && !data ? (
        <View className="items-center gap-item" accessibilityLabel="Loading">
          <View className="h-[112px] w-[112px] rounded-full bg-muted" />
          <View className="h-[20px] w-1/2 rounded-full bg-muted" />
          <View className="h-[14px] w-1/3 rounded-full bg-muted" />
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what="this profile" onRetry={() => void reload()} /> : null}

      {data ? (
        <View className="items-center">
          <Avatar person={data.person} size={112} />
          <Text className="mt-inset text-center font-display text-[28px] leading-[34px]">{data.person.name}</Text>
          {data.person.username && data.person.name !== `@${data.person.username}` ? (
            <Text className="mt-inline text-center text-[17px] leading-[22px] text-muted-foreground">
              @{data.person.username}
            </Text>
          ) : null}
          {data.bio ? <Text className="mt-item text-center text-[17px] leading-[22px]">{data.bio}</Text> : null}
          {data.inviteTo ? (
            <View className="mt-group self-stretch rounded-card bg-mint p-inset">
              <Text className="font-display text-[13px] leading-[18px] text-ink">Invite me to</Text>
              <Text className="mt-inline text-[17px] leading-[22px] text-ink">{data.inviteTo}</Text>
            </View>
          ) : null}

          <View className="mt-group self-stretch gap-stack">
            {relation === "self" ? (
              <Button onPress={() => router.push("/edit-profile")}>Edit profile</Button>
            ) : relation === "friends" ? (
              <Button onPress={() => router.push("/create")}>Make a plan together</Button>
            ) : relation === "requested" ? (
              <Button variant="tinted" onPress={() => void act(() => removeFriend({ id }), "Request withdrawn")}>
                Requested · Tap to withdraw
              </Button>
            ) : relation === "incoming" && data.requestId ? (
              <>
                <Button
                  onPress={() => {
                    const requestId = data.requestId;
                    if (!requestId) return;
                    success();
                    setData({ ...data, relation: "friends", requestId: null });
                    void act(() => respondToFriendRequest({ id: requestId, accept: true }), `You and ${name} are now friends`);
                  }}
                >
                  Accept friend request
                </Button>
                <Button
                  variant="tinted"
                  onPress={() => {
                    const requestId = data.requestId;
                    if (requestId) void act(() => respondToFriendRequest({ id: requestId, accept: false }), "Request declined");
                  }}
                >
                  Decline
                </Button>
              </>
            ) : relation === UNKNOWN_ENUM_VALUE ? null : (
              <Button onPress={() => void act(() => sendFriendRequest({ userId: id }), `Friend request sent to ${name}`)}>
                Add friend
              </Button>
            )}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}
