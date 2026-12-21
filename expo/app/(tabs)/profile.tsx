import { cn } from "@/lib/utils";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { PlanRow } from "@/components/PlanRow";
import { useDatePalette, usePapers } from "@/lib/date-palette";
import { dayPapers } from "@/lib/day-colors";
import { Row } from "@/components/Row";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Shelf } from "@/components/ui/Shelf";
import { Text } from "@/components/ui/Text";
import {
  getMe,
  getMyPlanHistory,
  listFriends,
  listFriendsToCatchUp,
  type ListFriendsOutput,
  type ListFriendsToCatchUpOutput,
} from "@/lib/api.gen";
import { setPendingFriendRequests, setUnreadActivity } from "@/lib/badges";
import { dayKey, lastSeenLabel } from "@/lib/dates";
import { readable } from "@/lib/layout";
import { sampleCatchUps, sampleFriends, sampleProfile, useSampleData } from "@/lib/sample-data";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

type Friend = ListFriendsOutput["friends"][number];
type CatchUp = ListFriendsToCatchUpOutput["people"][number];

/** How many past plans show before "Show all". */
const PAST_PREVIEW = 5;
/** How many friends the row holds; the rest are behind "See all". */
const FRIENDS_IN_ROW = 12;

/** The name a person goes by in a small space: their first name, or their @username. */
const shortName = (name: string) => name.split(" ")[0] ?? name;

/** One number about the person, as a paper sticker. */
function Stat({ value, label, paper }: { value: number; label: string; paper: string }) {
  return (
    <View className={`min-h-[72px] flex-1 items-center justify-center rounded-card px-stack py-item ${paper}`} accessible>
      <Text className="font-display text-[24px] leading-[30px] text-ink">{value}</Text>
      <Text className="text-center text-[13px] leading-[18px] text-ink">{label}</Text>
    </View>
  );
}

/** A section's title, with an optional action at its trailing edge. */
function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View className="mt-group min-h-[44px] flex-row items-center gap-item">
      <Text accessibilityRole="header" className="flex-1 font-display text-[17px] leading-[22px]">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${action}: ${title}`}
          onPress={onAction}
          className="min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
        >
          <Text className="text-[15px] leading-[20px] text-primary">{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A sideways row that runs to the screen's edges, past the page margin. */
function Bleed({ children }: { children: ReactNode }) {
  return <View style={{ marginHorizontal: -space.margin }}>{children}</View>;
}

function FriendFace({ friend }: { friend: Friend }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={friend.name}
      onPress={() => router.push(`/person/${friend.userId}`)}
      className="items-center gap-stack active:opacity-60"
    >
      <Avatar person={friend} size={64} />
      <Text className="text-center text-[13px] leading-[18px]" numberOfLines={1}>
        {shortName(friend.name)}
      </Text>
    </Pressable>
  );
}

function CatchUpCard({ item }: { item: CatchUp }) {
  const t = useT();
  return (
    <View className="items-center rounded-card bg-secondary p-inset">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.person.name}
        onPress={() => router.push(`/person/${item.person.userId}`)}
        className="items-center self-stretch active:opacity-60"
      >
        <Avatar person={item.person} size={64} />
        <Text className="mt-stack text-center font-display text-[17px] leading-[22px]" numberOfLines={1}>
          {shortName(item.person.name)}
        </Text>
        <Text className="text-center text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
          {lastSeenLabel(item.lastSeen)}
        </Text>
      </Pressable>
      <Button
        variant="tinted"
        className="mt-item self-stretch"
        accessibilityLabel={t("Suggest a plan with {name}", { name: item.person.name })}
        onPress={() => router.push(`/create?invite=${item.person.userId}`)}
      >
        {t("Suggest a plan")}
      </Button>
    </View>
  );
}

export default function ProfileScreen() {
  const t = useT();
  const stickers = usePapers();
  const palette = useDatePalette();
  const padding = useTabScreenPadding();
  const [loadingMore, setLoadingMore] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const sample = useSampleData();
  const { data, setData, failed, loading, reload } = useLoad(sample ? "profile-sample" : "profile", async () => {
    // Store screenshots: a made-up profile in place of the signed-in account.
    if (sample) return { ...sampleProfile(), friends: sampleFriends().friends };
    const today = dayKey(new Date());
    const [me, history, friends] = await Promise.all([getMe(), getMyPlanHistory({ today }), listFriends()]);
    setPendingFriendRequests(me.pendingFriendRequests);
    setUnreadActivity(me.unreadActivity);
    return { ...me, history, friends: friends.friends };
  });
  // The slowest read, so the rest of the profile shows without waiting for it. The profile still opens when
  // this one section can't be loaded; the section is then left out.
  const { data: catchUps } = useLoad(sample ? "profile-catch-ups-sample" : "profile-catch-ups", async () =>
    sample ? sampleCatchUps().people : (await listFriendsToCatchUp({ today: dayKey(new Date()) })).people,
  );
  const missing = data ? [!data.me.avatarUrl && t("a photo"), !data.bio && t("a line about you")].filter(Boolean) : [];
  const past = data?.history.pastPlans ?? [];
  const papers = dayPapers(past, palette);
  const pastCount = data?.history.pastCount ?? 0;

  const more = async () => {
    const offset = data?.history.nextOffset;
    if (!showAll || !data || offset == null || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getMyPlanHistory({ today: dayKey(new Date()), offset });
      setData({
        ...data,
        history: { ...page, pastPlans: [...data.history.pastPlans, ...page.pastPlans] },
      });
    } catch {
      // The list keeps what it has; scrolling again retries.
    } finally {
      setLoadingMore(false);
    }
  };

  const header = (
    <View>
      <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
        {t("Profile")}
      </Text>

      {loading && !data ? (
        <View className="mt-group items-center gap-item" accessibilityLabel={t("Loading")}>
          <View className="h-[112px] w-[112px] rounded-full bg-muted" />
          <View className="h-[20px] w-1/2 rounded-full bg-muted" />
          <View className="h-[14px] w-1/3 rounded-full bg-muted" />
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what={t("your profile")} onRetry={() => void reload()} /> : null}

      {data ? (
        <View className="mt-group items-center">
          <Avatar person={data.me} size={112} />
          <Text className="mt-inset text-center font-display text-[22px] leading-[28px]">{data.me.name}</Text>
          {data.me.username && data.me.name !== `@${data.me.username}` ? (
            <Text className="mt-inline text-center text-[17px] leading-[22px] text-muted-foreground">
              @{data.me.username}
            </Text>
          ) : null}
          {data.bio ? <Text className="mt-item text-center text-[17px] leading-[22px]">{data.bio}</Text> : null}
        </View>
      ) : null}

      {data ? (
        <View className="mt-group flex-row gap-stack">
          <Stat value={data.friendCount} label={data.friendCount === 1 ? t("Friend") : t("Friends")} paper={stickers[1]} />
          <Stat value={data.history.upcomingCount} label={t("Coming up")} paper={stickers[0]} />
          <Stat value={pastCount} label={pastCount === 1 ? t("Past plan") : t("Past plans")} paper={stickers[3]} />
        </View>
      ) : null}

      {missing.length > 0 ? (
        <View className={cn("mt-group rounded-card p-inset", stickers[0])}>
          <Text className="font-display text-[17px] leading-[22px] text-ink">{t("Almost there!")}</Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-ink">
            {t("Add {things} so friends recognise you.", { things: missing.join(t(" and ")) })}
          </Text>
        </View>
      ) : null}

      <View className="mt-group gap-stack">
        <Button onPress={() => router.push("/edit-profile")}>
          {missing.length > 0 ? t("Finish your profile") : t("Edit profile")}
        </Button>
      </View>
      <View className="mt-group">
        <Row label={t("Notifications")} onPress={() => router.push("/activity")} />
        <Row label={t("Settings")} onPress={() => router.push("/settings")} />
      </View>

      {data ? (
        <>
          <SectionHeader
            title={t("Friends")}
            {...(data.friends.length > 0 ? { action: t("See all"), onAction: () => router.push("/friends") } : {})}
          />
          {data.friends.length > 0 ? (
            <Bleed>
              <Shelf
                accessibilityLabel={t("Friends")}
                data={data.friends.slice(0, FRIENDS_IN_ROW)}
                keyExtractor={(friend) => friend.userId}
                renderItem={(friend) => <FriendFace friend={friend} />}
                itemWidth={72}
              />
            </Bleed>
          ) : (
            <View className="gap-item">
              <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("Friends you add will show up here.")}</Text>
              <Button variant="tinted" onPress={() => router.push("/friends")}>
                {t("Find friends")}
              </Button>
            </View>
          )}
          <SectionHeader title={t("Past plans")} />
        </>
      ) : null}
    </View>
  );

  const footer = data ? (
    <View>
      {loadingMore ? <ActivityIndicator className="my-inset" /> : null}
      {pastCount > PAST_PREVIEW ? (
        <Button variant="tinted" className="mt-stack" onPress={() => setShowAll(!showAll)}>
          {showAll ? t("Show fewer") : t("Show all {pastCount} past plans", { pastCount })}
        </Button>
      ) : null}

      {catchUps && data.friends.length > 0 ? (
        <>
          <SectionHeader title={t("Haven't seen in a while")} />
          {catchUps.length > 0 ? (
            <Bleed>
              <Shelf
                accessibilityLabel={t("Friends you haven't seen in a while")}
                data={catchUps}
                keyExtractor={(item) => item.person.userId}
                renderItem={(item) => <CatchUpCard item={item} />}
                itemWidth={200}
              />
            </Bleed>
          ) : (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              {t("You've seen everyone lately, or already have plans with them.")}
            </Text>
          )}
        </>
      ) : null}
    </View>
  ) : undefined;

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      className="flex-1 bg-background"
      data={showAll ? past : past.slice(0, PAST_PREVIEW)}
      keyExtractor={(plan) => plan.id}
      renderItem={({ item }) => <PlanRow plan={item} past papers={papers} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        data ? (
          <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("Plans you went to will show up here.")}</Text>
        ) : undefined
      }
      ListFooterComponent={footer}
      onEndReached={() => void more()}
      onEndReachedThreshold={0.5}
      contentContainerStyle={[readable, padding, { paddingHorizontal: space.margin }]}
    />
  );
}
