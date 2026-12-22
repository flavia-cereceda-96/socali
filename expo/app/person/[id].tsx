import { cn } from "@/lib/utils";
import { usePapers } from "@/lib/date-palette";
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
  acceptCalendarShare,
  blockPerson,
  endCalendarShare,
  requestCalendarShare,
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
import { useT } from "@/lib/i18n";

export default function PersonScreen() {
  const t = useT();
  const papers = usePapers();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, setData, failed, loading, reload } = useLoad(`person-${id}`, () => getPerson({ id }));
  const name = data?.person.name ?? t("this person");

  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      toast.show({ message: done });
      await reload();
    } catch {
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  const block = async () => {
    if (!(await confirm(t("Block {name}?", { name }), t("Their profile and everything they post is hidden from you. You can unblock them in Settings."), t("Block")))) return;
    try {
      await blockPerson({ userId: id });
      toast.show({ message: t("{name} is blocked 🚫", { name }) });
      router.back();
    } catch {
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  const unfriend = async () => {
    if (!(await confirm(t("Remove {name} from your friends?", { name }), t("You can send a new friend request later."), t("Remove")))) return;
    await act(() => removeFriend({ id }), t("Friend removed"));
  };

  const stopSharing = async () => {
    if (!(await confirm(t("Stop sharing calendars with {name}?", { name }), t("You'll both go back to seeing only busy days."), t("Stop sharing")))) return;
    await act(() => endCalendarShare({ id }), t("Calendars are no longer shared"));
  };

  const relation = data?.relation;
  const share = data?.calendarShare;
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
              label: t("More"),
              menu: [
                ...(relation === "friends" ? [{ label: t("Remove friend"), onPress: () => void unfriend() }] : []),
                {
                  label: t("Report"),
                  icon: "flag" as const,
                  onPress: () =>
                    router.push({ pathname: "/report", params: { type: "profile", id, authorId: id, name } }),
                },
                { label: t("Block"), destructive: true, onPress: () => void block() },
              ],
            },
          ]}
        />
      ) : null}

      {loading && !data ? (
        <View className="items-center gap-item" accessibilityLabel={t("Loading")}>
          <View className="h-[112px] w-[112px] rounded-full bg-muted" />
          <View className="h-[20px] w-1/2 rounded-full bg-muted" />
          <View className="h-[14px] w-1/3 rounded-full bg-muted" />
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what={t("this profile")} onRetry={() => void reload()} /> : null}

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
            <View className={cn("mt-group self-stretch rounded-card p-inset", papers[0])}>
              <Text className="font-display text-[13px] leading-[18px] text-ink">{t("Invite me to")}</Text>
              <Text className="mt-inline text-[17px] leading-[22px] text-ink">{data.inviteTo}</Text>
            </View>
          ) : null}

          <View className="mt-group self-stretch gap-stack">
            {relation === "self" ? (
              <Button onPress={() => router.push("/edit-profile")}>{t("Edit profile")}</Button>
            ) : relation === "friends" ? (
              <Button onPress={() => router.push("/create")}>{t("Make a plan together")}</Button>
            ) : relation === "requested" ? (
              <Button variant="tinted" onPress={() => void act(() => removeFriend({ id }), t("Request withdrawn"))}>
                {t("Requested · Tap to withdraw")}
              </Button>
            ) : relation === "incoming" && data.requestId ? (
              <>
                <Button
                  onPress={() => {
                    const requestId = data.requestId;
                    if (!requestId) return;
                    success();
                    setData({ ...data, relation: "friends", requestId: null });
                    void act(() => respondToFriendRequest({ id: requestId, accept: true }), t("You and {name} are now friends 🤝", { name }));
                  }}
                >
                  {t("Accept friend request")}
                </Button>
                <Button
                  variant="tinted"
                  onPress={() => {
                    const requestId = data.requestId;
                    if (requestId) void act(() => respondToFriendRequest({ id: requestId, accept: false }), t("Request declined"));
                  }}
                >
                  {t("Decline")}
                </Button>
              </>
            ) : relation === UNKNOWN_ENUM_VALUE ? null : (
              <Button onPress={() => void act(() => sendFriendRequest({ userId: id }), t("Friend request sent to {name} 💌", { name }))}>
                {t("Add friend")}
              </Button>
            )}
          </View>

          {relation === "friends" && share && share !== UNKNOWN_ENUM_VALUE ? (
            <View className="mt-group self-stretch gap-stack rounded-card bg-card p-inset">
              <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
                {t("Shared calendars")}
              </Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                {share === "sharing"
                  ? t("You and {name} see each other's plans by name on the calendar.", { name })
                  : share === "incoming"
                    ? t("{name} wants to share calendars. You'd both see each other's plans by name, not just busy days.", { name })
                    : share === "requested"
                      ? t("Waiting for {name} to accept.", { name })
                      : t("See each other's plans by name on the calendar, not just busy days. Good for couples and close friends.")}
              </Text>
              {share === "sharing" ? (
                <Button variant="tinted" onPress={() => void stopSharing()}>
                  {t("Stop sharing")}
                </Button>
              ) : share === "incoming" ? (
                <>
                  <Button
                    onPress={() => {
                      success();
                      void act(() => acceptCalendarShare({ id }), t("You and {name} now share calendars 📅", { name }));
                    }}
                  >
                    {t("Share calendars")}
                  </Button>
                  <Button variant="tinted" onPress={() => void act(() => endCalendarShare({ id }), t("Request declined"))}>
                    {t("Decline")}
                  </Button>
                </>
              ) : share === "requested" ? (
                <Button variant="tinted" onPress={() => void act(() => endCalendarShare({ id }), t("Request withdrawn"))}>
                  {t("Withdraw request")}
                </Button>
              ) : (
                <Button
                  variant="tinted"
                  onPress={() => void act(() => requestCalendarShare({ userId: id }), t("Calendar request sent to {name} 📅", { name }))}
                >
                  {t("Ask to share calendars")}
                </Button>
              )}
            </View>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}
