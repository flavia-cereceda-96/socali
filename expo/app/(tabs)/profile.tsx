import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { PlanRow } from "@/components/PlanRow";
import { Row } from "@/components/Row";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getMe, getMyPlanHistory } from "@/lib/api.gen";
import { setPendingFriendRequests, setUnreadActivity } from "@/lib/badges";
import { dayKey } from "@/lib/dates";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { sampleProfile, useSampleData } from "@/lib/sample-data";
import { useLoad } from "@/lib/useLoad";

/** One number about the person, as a paper sticker. */
function Stat({ value, label, paper }: { value: number; label: string; paper: string }) {
  return (
    <View className={`min-h-[72px] flex-1 items-center justify-center rounded-card px-stack py-item ${paper}`} accessible>
      <Text className="font-display text-[24px] leading-[30px] text-ink">{value}</Text>
      <Text className="text-center text-[13px] leading-[18px] text-ink">{label}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const padding = useTabScreenPadding();
  const [loadingMore, setLoadingMore] = useState(false);
  const sample = useSampleData();
  const { data, setData, failed, loading, reload } = useLoad(sample ? "profile-sample" : "profile", async () => {
    // Store screenshots: a made-up profile in place of the signed-in account.
    if (sample) return sampleProfile();
    const [me, history] = await Promise.all([getMe(), getMyPlanHistory({ today: dayKey(new Date()) })]);
    setPendingFriendRequests(me.pendingFriendRequests);
    setUnreadActivity(me.unreadActivity);
    return { ...me, history };
  });
  const missing = data ? [!data.me.avatarUrl && "a photo", !data.bio && "a line about you"].filter(Boolean) : [];

  const more = async () => {
    const offset = data?.history.nextOffset;
    if (!data || offset == null || loadingMore) return;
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
        Profile
      </Text>

      {loading && !data ? (
        <View className="mt-group items-center gap-item" accessibilityLabel="Loading">
          <View className="h-[112px] w-[112px] rounded-full bg-muted" />
          <View className="h-[20px] w-1/2 rounded-full bg-muted" />
          <View className="h-[14px] w-1/3 rounded-full bg-muted" />
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what="your profile" onRetry={() => void reload()} /> : null}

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
          <Stat value={data.friendCount} label={data.friendCount === 1 ? "Friend" : "Friends"} paper="bg-lilac" />
          <Stat value={data.history.upcomingCount} label="Coming up" paper="bg-mint" />
          <Stat value={data.history.pastCount} label={data.history.pastCount === 1 ? "Past plan" : "Past plans"} paper="bg-peach" />
        </View>
      ) : null}

      {missing.length > 0 ? (
        <View className="mt-group rounded-card bg-mint p-inset">
          <Text className="font-display text-[17px] leading-[22px] text-ink">Almost there!</Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-ink">
            Add {missing.join(" and ")} so friends recognise you.
          </Text>
        </View>
      ) : null}

      <View className="mt-group gap-stack">
        <Button onPress={() => router.push("/edit-profile")}>
          {missing.length > 0 ? "Finish your profile" : "Edit profile"}
        </Button>
      </View>
      <View className="mt-group">
        <Row label="Notifications" onPress={() => router.push("/activity")} />
        <Row label="Settings" onPress={() => router.push("/settings")} />
      </View>

      {data ? (
        <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
          Past plans
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      data={data?.history.pastPlans ?? []}
      keyExtractor={(plan) => plan.id}
      renderItem={({ item }) => <PlanRow plan={item} past />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        data ? (
          <Text className="text-[17px] leading-[22px] text-muted-foreground">Plans you went to will show up here.</Text>
        ) : undefined
      }
      ListFooterComponent={loadingMore ? <ActivityIndicator className="my-inset" /> : undefined}
      onEndReached={() => void more()}
      onEndReachedThreshold={0.5}
      contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}
    />
  );
}
