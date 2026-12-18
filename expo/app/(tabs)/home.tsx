import { router } from "expo-router";
import { useState } from "react";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { Faces } from "@/components/Avatar";
import { PlanRow, type Plan } from "@/components/PlanRow";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { TabActionFab } from "@/components/tab-action";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getMe, listPlans, respondToPlan } from "@/lib/api.gen";
import { setPendingFriendRequests, setUnreadActivity, useUnreadActivity } from "@/lib/badges";
import { dayKey, dayLabel, timeLabel } from "@/lib/dates";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { tabAction } from "@/lib/tabs";
import { symbolProps } from "@/lib/symbols";
import { depth, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";

/** The next plan the person is going to, as the purple sticker that leads the screen. */
function NextPlan({ plan }: { plan: Plan }) {
  return (
    <Pressable
      className="rounded-hero bg-grape p-margin active:opacity-90"
      style={[depth.sticker, { transform: [{ rotate: "-1.5deg" }] }]}
      onPress={() => router.push(`/plan/${plan.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Next plan: ${plan.title}, ${plan.date ? dayLabel(plan.date) : "date to be decided"}`}
    >
      <View className="self-start rounded-full bg-mint-strong px-item py-inline">
        <Text className="font-display text-[11px] tracking-widest text-ink">
          {plan.date ? dayLabel(plan.date).toUpperCase() : "DATE TO BE DECIDED"}
        </Text>
      </View>
      <Text className="mt-item font-display text-[28px] leading-[34px] text-white" numberOfLines={3}>
        {plan.title}
      </Text>
      {plan.time ? <Text className="mt-inline text-[17px] leading-[22px] text-white">{timeLabel(plan.time)}</Text> : null}
      {plan.going.length > 0 ? (
        <View className="mt-inset flex-row items-center gap-stack">
          <Faces people={plan.going} />
          <Text className="flex-1 font-strong text-[13px] text-white">{plan.goingCount} going</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function HomeScreen() {
  const padding = useTabScreenPadding();
  const toast = useToast();
  const colors = useThemeColors();
  const unread = useUnreadActivity();
  const [refreshing, setRefreshing] = useState(false);
  const { data, setData, failed, loading, reload } = useLoad("home", async () => {
    const [me, plans] = await Promise.all([getMe(), listPlans({ from: dayKey(new Date()) })]);
    setPendingFriendRequests(me.pendingFriendRequests);
    setUnreadActivity(me.unreadActivity);
    return { me, plans: plans.plans };
  });

  const plans = data?.plans ?? [];
  const waiting = plans.filter((p) => !p.isMine && p.myStatus === "pending");
  const coming = plans.filter((p) => !waiting.includes(p));
  const next = coming.find((p) => p.myStatus === "confirmed");
  const later = coming.filter((p) => p !== next);

  const answer = async (plan: Plan, status: "confirmed" | "declined") => {
    const before = data;
    if (!before) return;
    // Shown at once; the server answer follows.
    setData({
      ...before,
      plans:
        status === "declined"
          ? before.plans.filter((p) => p.id !== plan.id)
          : before.plans.map((p) => (p.id === plan.id ? { ...p, myStatus: status } : p)),
    });
    try {
      await respondToPlan({ id: plan.id, status });
      if (status === "confirmed") success();
      toast.show({ message: status === "confirmed" ? `You're going to ${plan.title}` : `Declined ${plan.title}` });
      void reload();
    } catch {
      setData(before);
      toast.show({ message: "Your reply wasn't saved. Try again." });
    }
  };

  const firstName = data?.me.me.name.replace(/^@/, "").split(" ")[0];

  const header = (
    <View>
      <View className="flex-row items-center gap-item">
        <Text accessibilityRole="header" className="flex-1 font-display text-[28px] leading-[34px]" numberOfLines={1}>
          {firstName ? `Hi, ${firstName}` : "Hi"}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
          onPress={() => router.push("/activity")}
          className="h-[44px] w-[44px] items-center justify-center rounded-full bg-secondary active:bg-muted"
        >
          <SymbolView {...symbolProps(unread > 0 ? "bell.badge" : "bell")} size={22} tintColor={colors.foreground} />
          {unread > 0 ? <View className="absolute right-[9px] top-[9px] h-[10px] w-[10px] rounded-full bg-destructive" /> : null}
        </Pressable>
      </View>
      {loading && !data ? (
        <View className="mt-group">
          <View className="h-[168px] rounded-hero bg-muted" />
          <View className="mt-group">
            <RowsSkeleton />
          </View>
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what="your plans" onRetry={() => void reload()} /> : null}
      {next ? (
        <View className="mt-group">
          <NextPlan plan={next} />
        </View>
      ) : null}
      {waiting.length > 0 ? (
        <View className="mt-group">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            Needs your reply
          </Text>
          <View className="mt-stack">
            {waiting.map((plan) => (
              <PlanRow key={plan.id} plan={plan} onAnswer={answer} />
            ))}
          </View>
        </View>
      ) : null}
      {later.length > 0 ? (
        <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
          Coming up
        </Text>
      ) : null}
    </View>
  );

  const empty =
    data && plans.length === 0 ? (
      <View className="mt-group items-start gap-item">
        <Text className="text-[17px] leading-[22px] text-muted-foreground">
          Plans you make or are invited to will show up here.
        </Text>
        <Button onPress={() => router.push("/create")}>Make a plan</Button>
      </View>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={later}
        keyExtractor={(plan) => plan.id}
        renderItem={({ item }) => <PlanRow plan={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
      />
      <TabActionFab action={tabAction} />
    </View>
  );
}
