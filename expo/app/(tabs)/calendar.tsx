import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";

import { MonthView, type YearMonth } from "@/components/MonthView";
import { PlanRow } from "@/components/PlanRow";
import { LoadFailed } from "@/components/ScreenStates";
import { TabActionFab } from "@/components/tab-action";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getMe, listPlans } from "@/lib/api.gen";
import { useDatePalette } from "@/lib/date-palette";
import { DATE_PALETTES } from "@/lib/day-colors";
import { dayKey, dayLabel, planDays } from "@/lib/dates";
import { readable } from "@/lib/layout";
import { sampleCalendar, useSampleData } from "@/lib/sample-data";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { tabAction } from "@/lib/tabs";
import { useLoad } from "@/lib/useLoad";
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
      <MonthView
        month={month}
        onMonthChange={setMonth}
        marked={marked}
        selected={selected}
        onSelect={setSelected}
        weekStartsOnSunday={data?.weekStartsOnSunday ?? false}
      />
      {failed ? <LoadFailed what={t("this month's plans")} onRetry={() => void reload()} /> : null}
      <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
        {dayLabel(selected)}
      </Text>
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <FlatList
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
    </View>
  );
}
