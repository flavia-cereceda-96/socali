import { Image } from "expo-image";
import { router, useGlobalSearchParams } from "expo-router";
import { useState } from "react";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { Faces } from "@/components/Avatar";
import { GettingStarted } from "@/components/GettingStarted";
import { PlanRow, type Plan } from "@/components/PlanRow";
import { useDatePalette } from "@/lib/date-palette";
import { NEXT_PLAN_PAPERS, dayPapers } from "@/lib/day-colors";
import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { TabActionFab } from "@/components/tab-action";
import { OpenPolls } from "@/components/OpenPolls";
import { WaitingForYou } from "@/components/WaitingForYou";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { track, trackRsvp } from "@/lib/analytics";
import { getMe, listMemories, listPlans, respondToFriendRequest, respondToPlan, updateMe, type ListMemoriesOutput } from "@/lib/api.gen";
import { setPendingFriendRequests, setUnreadActivity, useUnreadActivity } from "@/lib/badges";
import { datedDayLabel, dayKey, deviceTimeZone, pastDayLabel, splitByMonth, timeLabel, monthInSentence } from "@/lib/dates";
import { success } from "@/lib/haptics";
import { openPolls, waitingItems, waitingPlanIds, type FriendRequest } from "@/lib/home-waiting";
import { readable } from "@/lib/layout";
import { turnOnPush } from "@/lib/push";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { tabAction } from "@/lib/tabs";
import { sampleHome, sampleNewHome, useSampleData } from "@/lib/sample-data";
import { symbolProps } from "@/lib/symbols";
import { depth, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";
import { syncHolidayCountryWithAccount } from "@/lib/holiday-country";
import { syncLanguageWithAccount, useT } from "@/lib/i18n";

/** The next plan the person is going to, as the card that leads the screen in their date colours, date included. */
function NextPlan({ plan }: { plan: Plan }) {
  const t = useT();
  const papers = NEXT_PLAN_PAPERS[useDatePalette()];
  return (
    <Pressable
      className={cn("rounded-hero p-margin active:opacity-90", papers.card)}
      style={depth.sticker}
      onPress={() => router.push(`/plan/${plan.id}`)}
      accessibilityRole="button"
      accessibilityLabel={t("Next plan: {title}, {day}", { title: plan.title, day: plan.date ? datedDayLabel(plan.date) : t("date to be decided") })}
    >
      <View className={cn("self-start rounded-full px-item py-inline", papers.tag)}>
        <Text className="font-display text-[11px] tracking-widest text-ink">
          {plan.date ? datedDayLabel(plan.date).toUpperCase() : t("DATE TO BE DECIDED")}
        </Text>
      </View>
      <Text className="mt-item font-display text-[28px] leading-[34px] text-white" numberOfLines={3}>
        {plan.title}
      </Text>
      {plan.time ? <Text className="mt-inline text-[17px] leading-[22px] text-white">{timeLabel(plan.time)}</Text> : null}
      {plan.going.length > 0 ? (
        <View className="mt-inset flex-row items-center gap-stack">
          <Faces people={plan.going} />
          <Text className="flex-1 font-strong text-[13px] text-white">{t("{n} going", { n: plan.goingCount })}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

type Memory = ListMemoriesOutput["memories"][number];
type HomeRow =
  | { kind: "heading"; key: string; title: string }
  | { kind: "note"; key: string; text: string }
  | { kind: "plan"; key: string; plan: Plan };

/** A past plan as a strip of its photos; tapping it opens the plan. */
function MemoryCard({ memory }: { memory: Memory }) {
  const t = useT();
  const colors = useThemeColors();
  const extra = memory.photoCount - memory.photos.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${memory.title}, ${pastDayLabel(memory.date)}, ${memory.photoCount === 1 ? t("1 photo") : t("{n} photos", { n: memory.photoCount })}`}
      onPress={() => router.push(`/plan/${memory.planId}`)}
      className="mb-inset active:opacity-80"
    >
      <View className="flex-row gap-inline overflow-hidden rounded-card">
        {memory.photos.map((photo, i) => (
          <View key={photo.id} className="flex-1">
            <Image
              source={{ uri: photo.url }}
              contentFit="cover"
              transition={200}
              style={{ width: "100%", aspectRatio: memory.photos.length === 1 ? 16 / 9 : 1, backgroundColor: colors.muted }}
            />
            {extra > 0 && i === memory.photos.length - 1 ? (
              <View className="absolute bottom-[8px] right-[8px] rounded-full bg-ink px-item py-inline">
                <Text className="font-strong text-[13px] leading-[18px] text-white">+{extra}</Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
      <Text className="mt-stack font-display text-[17px] leading-[22px]" numberOfLines={1}>
        {memory.title}
      </Text>
      <Text className="text-[13px] leading-[18px] text-muted-foreground">{pastDayLabel(memory.date)}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const t = useT();
  const palette = useDatePalette();
  const padding = useTabScreenPadding();
  const toast = useToast();
  const colors = useThemeColors();
  const unread = useUnreadActivity();
  const [refreshing, setRefreshing] = useState(false);
  const sample = useSampleData();
  // Store screenshots of the first day: `lovable-sample-new=1` shows the sample account before it has anything.
  const fresh = useGlobalSearchParams()["lovable-sample-new"] === "1";
  const { data, setData, failed, loading, reload } = useLoad(sample ? `home-sample-${fresh}` : "home", async () => {
    // Store screenshots: made-up plans in place of the signed-in account.
    if (sample) return fresh ? sampleNewHome() : sampleHome();
    const today = dayKey(new Date());
    const [me, plans] = await Promise.all([getMe(), listPlans({ from: today })]);
    setPendingFriendRequests(me.pendingFriendRequests);
    setUnreadActivity(me.unreadActivity);
    // A language picked on this phone goes to the account; a phone with no pick follows the account.
    void syncLanguageWithAccount(me.language);
    void syncHolidayCountryWithAccount(me.holidayCountry);
    // Reminders are timed where the person is: the account follows this phone's time zone.
    const zone = deviceTimeZone();
    if (zone && zone !== me.timeZone) void updateMe({ timeZone: zone }).catch(() => undefined);
    return { me, plans: plans.plans };
  });
  // Memories are an extra and the slowest read, so the plans show without waiting for them.
  const { data: memoryData, reload: reloadMemories } = useLoad(sample ? `home-memories-sample-${fresh}` : "home-memories", async () =>
    sample ? (fresh ? [] : sampleHome().memories) : (await listMemories({ today: dayKey(new Date()) })).memories,
  );

  const plans = data?.plans ?? [];
  // Everything that waits for the person, in one block. A server from before friend requests came with the profile
  // leaves them out: read as none.
  const waiting = waitingItems(plans, data?.me.friendRequests ?? [], dayKey(new Date()));
  // Votes to give and invitations to answer show there instead of in the lists below.
  const waitingIds = waitingPlanIds(waiting);
  // Polls still running get their own block under it, so the votes so far are one tap away and each plan shows once.
  const polls = openPolls(plans, waiting, dayKey(new Date()));
  const pollIds = new Set(polls.map((poll) => poll.plan.id));
  const coming = plans.filter((p) => !waitingIds.has(p.id) && !pollIds.has(p.id));
  const next = coming.find((p) => p.myStatus === "confirmed");
  const later = coming.filter((p) => p !== next);
  const { thisMonth, nextMonth, nextMonthName } = splitByMonth(later);
  const undated = later.filter((p) => !p.date);
  const memories = memoryData ?? [];
  // One colour per day across the whole screen: the same day matches in every section.
  const papers = dayPapers(plans, palette);

  const rows: HomeRow[] = [];
  if (data && plans.length > 0) {
    rows.push({ kind: "heading", key: "h-this", title: t("Coming soon in {month}", { month: monthInSentence() }) });
    if (thisMonth.length === 0) {
      rows.push({ kind: "note", key: "n-this", text: next ? t("Nothing else planned this month.") : t("Nothing planned this month yet.") });
    }
    for (const plan of thisMonth) rows.push({ kind: "plan", key: plan.id, plan });
    if (nextMonth.length > 0) {
      rows.push({ kind: "heading", key: "h-next", title: nextMonthName });
      for (const plan of nextMonth) rows.push({ kind: "plan", key: plan.id, plan });
    }
    if (undated.length > 0) {
      rows.push({ kind: "heading", key: "h-undated", title: t("Date to be decided") });
      for (const plan of undated) rows.push({ kind: "plan", key: plan.id, plan });
    }
  }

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
      trackRsvp(await respondToPlan({ id: plan.id, status }));
      track("home_action_done", { action: status === "confirmed" ? "going" : "cant_go" });
      if (status === "confirmed") success();
      toast.show({ message: status === "confirmed" ? t("You're going to {title} 🎉", { title: plan.title }) : t("Declined {title}", { title: plan.title }) });
      void reload();
    } catch {
      setData(before);
      toast.show({ message: t("Your reply wasn't saved. Try again. 😕") });
    }
  };

  const answerFriend = async (request: FriendRequest, accept: boolean) => {
    const before = data;
    if (!before) return;
    const left = (before.me.friendRequests ?? []).filter((r) => r.id !== request.id);
    const count = Math.max(0, before.me.pendingFriendRequests - 1);
    // Gone at once, and the Friends tab's badge with it; both come back if saving fails.
    setData({
      ...before,
      me: { ...before.me, friendRequests: left, pendingFriendRequests: count, friendCount: before.me.friendCount + (accept ? 1 : 0) },
    });
    setPendingFriendRequests(count);
    try {
      await respondToFriendRequest({ id: request.id, accept });
      track("home_action_done", { action: accept ? "friend_accepted" : "friend_declined" });
      if (accept) success();
      toast.show({ message: accept ? t("You and {name} are now friends 🤝", { name: request.from.name }) : t("Request declined") });
    } catch {
      setData(before);
      setPendingFriendRequests(before.me.pendingFriendRequests);
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  const firstName = data?.me.me.name.replace(/^@/, "").split(" ")[0];

  const header = (
    <View>
      <View className="flex-row items-center gap-item">
        <Text accessibilityRole="header" className="flex-1 font-display text-[28px] leading-[34px]" numberOfLines={1}>
          {firstName ? t("Hi, {firstName}", { firstName }) : t("Hi")}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? t("Notifications, {unread} new", { unread }) : t("Notifications")}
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
      {failed && !data ? <LoadFailed what={t("your plans")} onRetry={() => void reload()} /> : null}
      {next ? (
        <View className="mt-group">
          <NextPlan plan={next} />
        </View>
      ) : null}
      <WaitingForYou items={waiting} onAnswer={answer} onFriend={answerFriend} />
      <OpenPolls polls={polls} />
      {data ? (
        <GettingStarted
          userId={data.me.me.userId}
          facts={{
            hasPhoto: !!data.me.me.avatarUrl,
            friendCount: data.me.friendCount,
            // A server from before these counts leaves them out: read as none.
            sentFriendRequests: data.me.sentFriendRequests ?? 0,
            plansMade: data.me.plansMade ?? 0,
          }}
        />
      ) : null}
    </View>
  );

  const empty =
    data && plans.length === 0 ? (
      <View className="mt-group items-start gap-item">
        <Text className="text-[17px] leading-[22px] text-muted-foreground">
          {t("Plans you make or are invited to will show up here.")}
        </Text>
        <Button onPress={() => router.push("/create")}>{t("Make a plan")}</Button>
      </View>
    ) : undefined;

  const footer =
    memories.length > 0 ? (
      <View className="mt-group">
        <Text accessibilityRole="header" className="mb-item font-display text-[17px] leading-[22px]">
          {t("Memories")}
        </Text>
        {memories.map((memory) => (
          <MemoryCard key={memory.planId} memory={memory} />
        ))}
      </View>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) =>
          item.kind === "plan" ? (
            <PlanRow plan={item.plan} papers={papers} />
          ) : item.kind === "heading" ? (
            <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
              {item.title}
            </Text>
          ) : (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">{item.text}</Text>
          )
        }
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([reload(), reloadMemories()]);
              setRefreshing(false);
            }}
          />
        }
      />
      <TabActionFab action={tabAction} />
      {/* Asked once, the first time Home opens after sign-up or sign-in (the owner's choice). */}
      <NotificationPrimer
        when={!sample && !!data}
        symbol="bell.badge"
        title={t("Know when friends make plans")}
        body={t("Cali can tell you when a friend invites you, replies to your plan or leaves a comment. You can turn this off in Settings.")}
        onAnswer={(allowed) => {
          if (allowed) void turnOnPush().catch(() => {});
        }}
      />
    </View>
  );
}
