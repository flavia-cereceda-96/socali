import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";

import { FriendAvailability } from "@/components/FriendAvailability";
import { MonthView, type YearMonth } from "@/components/MonthView";
import { PlanRow } from "@/components/PlanRow";
import { LoadFailed } from "@/components/ScreenStates";
import { TabActionFab } from "@/components/tab-action";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getMe, listFriendBusyDays, listFriends, listPlans } from "@/lib/api.gen";
import { busyByDay, friendDot } from "@/lib/availability";
import { useDatePalette } from "@/lib/date-palette";
import { DATE_PALETTES } from "@/lib/day-colors";
import { dayKey, dayLabel, planDays } from "@/lib/dates";
import { readable } from "@/lib/layout";
import { sampleBusyDays, sampleCalendar, sampleFriends, useSampleData } from "@/lib/sample-data";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { tabAction } from "@/lib/tabs";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

export default function CalendarScreen() {
  const t = useT();
  const padding = useTabScreenPadding();
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [month, setMonth] = useState<YearMonth>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const from = dayKey(new Date(month.year, month.month, 1));
  const to = dayKey(new Date(month.year, month.month + 1, 0));
  const sample = useSampleData();
  const { data, failed, reload } = useLoad(`calendar-${from}${sample ? "-sample" : ""}`, async () => {
    // Store screenshots: made-up plans in place of the signed-in account.
    if (sample) return sampleCalendar(from, to);
    const [me, plans] = await Promise.all([getMe(), listPlans({ from, to })]);
    return { weekStartsOnSunday: me.weekStartsOnSunday, plans: plans.plans };
  });

  // Friends whose busy days are compared with the month; only the days come back, never the plans.
  const [compared, setCompared] = useState<string[]>([]);
  const friendList = useLoad(`calendar-friends${sample ? "-sample" : ""}`, async () =>
    sample ? sampleFriends().friends : (await listFriends()).friends,
  );
  const friends = friendList.data ?? [];
  const busy = useLoad(`calendar-busy-${from}-${compared.join(",")}${sample ? "-sample" : ""}`, async () => {
    if (compared.length === 0) return [];
    if (sample) return sampleBusyDays(compared, from, to).friends;
    return (await listFriendBusyDays({ friendIds: compared, from, to })).friends;
  });
  const busyDays = useMemo(() => busyByDay(compared, busy.data ?? []), [compared, busy.data]);
  const firstName = (id: string) => friends.find((friend) => friend.userId === id)?.name.split(" ")[0] ?? "";
  const friendDots = new Map([...busyDays].map(([day, places]) => [day, places.map(friendDot)]));
  const busyNames = new Map(
    [...busyDays].map(([day, places]) => [day, places.map((place) => firstName(compared[place] ?? "")).join(", ")]),
  );
  const busyOnSelected = busyDays.get(selected) ?? [];

  const byDay = useMemo(() => {
    const map = new Map<string, NonNullable<typeof data>["plans"]>();
    for (const plan of data?.plans ?? []) {
      for (const day of planDays(plan.date, plan.endDate)) map.set(day, [...(map.get(day) ?? []), plan]);
    }
    return map;
  }, [data]);
  const marked = useMemo(() => new Set(byDay.keys()), [byDay]);
  const dayPlans = byDay.get(selected) ?? [];
  // The plans listed all sit on the chosen day, so they share the palette's first paper.
  const paper = DATE_PALETTES[useDatePalette()][0];

  const header = (
    <View>
      {friends.length > 0 ? <FriendAvailability friends={friends} chosen={compared} onChange={setCompared} /> : null}
      <MonthView
        month={month}
        onMonthChange={setMonth}
        marked={marked}
        selected={selected}
        onSelect={setSelected}
        weekStartsOnSunday={data?.weekStartsOnSunday ?? false}
        friendDots={compared.length > 0 ? friendDots : undefined}
        busyNames={busyNames}
      />
      {failed ? <LoadFailed what={t("this month's plans")} onRetry={() => void reload()} /> : null}
      <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
        {dayLabel(selected)}
      </Text>
      {compared.length > 0 && busy.failed ? (
        <LoadFailed what={t("your friends' availability")} onRetry={() => void busy.reload()} />
      ) : null}
      {compared.length > 0 && !busy.failed && busy.data ? (
        <View className="mb-inset gap-stack">
          {compared.map((id, place) => (
            <View key={id} className="flex-row items-center gap-stack">
              <View className={cn("h-[10px] w-[10px] rounded-full", friendDot(place))} />
              <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
                {busyOnSelected.includes(place)
                  ? t("{name} is busy", { name: firstName(id) })
                  : t("{name} is free", { name: firstName(id) })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      className="bg-background"
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        data={dayPlans}
        keyExtractor={(plan) => plan.id}
        renderItem={({ item }) => <PlanRow plan={item} papers={item.date ? { [item.date]: paper } : undefined} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View className="items-start gap-item">
            <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("Nothing planned for this day.")}</Text>
            <Button variant="tinted" onPress={() => router.push({ pathname: "/create", params: { date: selected } })}>
              {t("Plan something")}
            </Button>
          </View>
        }
        contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}
      />
      <TabActionFab action={tabAction} />
    </KeyboardAvoidingView>
  );
}
