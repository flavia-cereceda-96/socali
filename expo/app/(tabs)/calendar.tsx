import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";

import { DayTimeline, type OwnBlock } from "@/components/DayTimeline";
import { FriendAvailability } from "@/components/FriendAvailability";
import { UnavailableSheet } from "@/components/UnavailableSheet";
import { MonthView, type YearMonth } from "@/components/MonthView";
import { PlanRow } from "@/components/PlanRow";
import { LoadFailed } from "@/components/ScreenStates";
import { TabActionFab } from "@/components/tab-action";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  getMe,
  listCalendarShares,
  listFriendBusyHours,
  listFriends,
  listHolidays,
  listPlans,
  listSharedCalendarPlans,
  listUnavailable,
} from "@/lib/api.gen";
import { busyMarks, busyOnDay, friendDot, friendRing } from "@/lib/availability";
import { useDatePalette } from "@/lib/date-palette";
import { DATE_PALETTES } from "@/lib/day-colors";
import { datedDayLabel, dayKey, planDays, shortDate, timeLabel } from "@/lib/dates";
import { syncHolidayCountryWithAccount, useHolidayCountry } from "@/lib/holiday-country";
import { countryName, HOLIDAY_PAPERS, holidaysByDay, longWeekend, longWeekendDays } from "@/lib/holidays";
import { readable } from "@/lib/layout";
import { SAMPLE_HOLIDAY_COUNTRY, sampleBusyHours, sampleCalendar, sampleFriends, sampleHolidays, useSampleData } from "@/lib/sample-data";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { tabAction } from "@/lib/tabs";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";
import { useLanguage, useT } from "@/lib/i18n";

export default function CalendarScreen() {
  const t = useT();
  const toast = useToast();
  const holidayPaper = HOLIDAY_PAPERS[useDatePalette()];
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
    // A country picked on this phone goes to the account; a phone with no pick follows the account.
    void syncHolidayCountryWithAccount(me.holidayCountry);
    return { weekStartsOnSunday: me.weekStartsOnSunday, plans: plans.plans };
  });

  // Public holidays where the person lives: an extra, so the month shows without waiting for them.
  const language = useLanguage();
  const ownCountry = useHolidayCountry();
  const country = sample ? SAMPLE_HOLIDAY_COUNTRY : ownCountry;
  const holidayLoad = useLoad(`calendar-holidays-${country}-${month.year}${sample ? "-sample" : ""}`, async () => {
    if (!country) return [];
    if (sample) return sampleHolidays(month.year);
    return (await listHolidays({ country, year: month.year })).holidays;
  });
  const holidays = useMemo(
    () => (country ? holidaysByDay(holidayLoad.data ?? [], country, language) : new Map<string, string>()),
    [holidayLoad.data, country, language],
  );
  const holidayOnSelected = holidays.get(selected);
  const weekend = useMemo(() => longWeekend(selected, new Set(holidays.keys())), [selected, holidays]);
  const longWeekends = useMemo(() => longWeekendDays(new Set(holidays.keys())), [holidays]);

  // Friends whose busy days are compared with the month; only the days come back, never the plans.
  const [compared, setCompared] = useState<string[]>([]);
  const friendList = useLoad(`calendar-friends${sample ? "-sample" : ""}`, async () =>
    sample ? sampleFriends().friends : (await listFriends()).friends,
  );
  const friends = friendList.data ?? [];
  const busy = useLoad(`calendar-busy-${from}-${compared.join(",")}${sample ? "-sample" : ""}`, async () => {
    if (compared.length === 0) return [];
    if (sample) return sampleBusyHours(compared, from, to);
    return (await listFriendBusyHours({ friendIds: compared, from, to })).friends;
  });
  // Only when a friend is busy comes back, never with what: a filled dot for a whole day, an outline for some hours.
  const marks = useMemo(() => busyMarks(compared, busy.data ?? []), [compared, busy.data]);
  const firstName = (id: string) => friends.find((friend) => friend.userId === id)?.name.split(" ")[0] ?? "";
  const friendDots = new Map(
    [...marks].map(([day, list]) => [
      day,
      list.map(({ place, whole }) => (whole ? friendDot(place) : `border-[1.5px] ${friendRing(place)}`)),
    ]),
  );
  const busyNames = new Map(
    [...marks].map(([day, list]) => [day, list.map(({ place }) => firstName(compared[place] ?? "")).join(", ")]),
  );
  const busyOnSelected = useMemo(() => busyOnDay(compared, busy.data ?? [], selected), [compared, busy.data, selected]);

  // Time the person marked as unavailable: theirs alone, label included.
  const own = useLoad(`calendar-unavailable-${from}${sample ? "-sample" : ""}`, async () =>
    sample ? [] : (await listUnavailable({ from, to })).blocks,
  );
  const ownBlocks = own.data ?? [];
  const blockedDays = useMemo(
    () => new Set((own.data ?? []).filter((block) => !block.start || !block.end).map((block) => block.date)),
    [own.data],
  );
  const [marking, setMarking] = useState<string | null>(null);
  const [opened, setOpened] = useState<OwnBlock | null>(null);
  const closeSheet = () => {
    setMarking(null);
    setOpened(null);
  };

  // Friends who agreed to share calendars show their plans by name; everyone else stays a dot.
  const shareList = useLoad(`calendar-shares${sample ? "-sample" : ""}`, async () =>
    sample ? [] : (await listCalendarShares()).shares.filter((s) => s.state === "sharing").map((s) => s.person.userId),
  );
  const sharing = compared.filter((id) => (shareList.data ?? []).includes(id));
  const shared = useLoad(`calendar-shared-${from}-${sharing.join(",")}`, async () =>
    sharing.length === 0 ? [] : (await listSharedCalendarPlans({ friendIds: sharing, from, to })).friends,
  );
  const sharedOnSelected = (id: string) =>
    shared.data
      ?.find((friend) => friend.userId === id)
      ?.plans.filter((plan) => planDays(plan.date, plan.endDate).includes(selected));

  const byDay = useMemo(() => {
    const map = new Map<string, NonNullable<typeof data>["plans"]>();
    for (const plan of data?.plans ?? []) {
      for (const day of planDays(plan.date, plan.endDate)) map.set(day, [...(map.get(day) ?? []), plan]);
    }
    return map;
  }, [data]);
  const marked = useMemo(() => new Set(byDay.keys()), [byDay]);
  const dayPlans = byDay.get(selected) ?? [];
  // Every booked day in the month sits on the same paper from the person's colour set, as do its plans' cards.
  const colorSet = useDatePalette();
  const paper = DATE_PALETTES[colorSet][0];
  const kindPapers = { friends: paper, solo: DATE_PALETTES[colorSet][1], pending: DATE_PALETTES[colorSet][3] };
  const declined = dayPlans.filter((plan) => plan.myStatus === "declined");
  const dayPaper = useMemo(() => new Map([...marked].map((day) => [day, paper])), [marked, paper]);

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
        blocked={blockedDays}
        busyNames={busyNames}
        holidays={holidays}
        longWeekends={longWeekends}
        papers={dayPaper}
      />
      {country ? (
        <View className="mt-stack flex-row items-center gap-stack">
          <View className={cn("h-[10px] w-[10px] rounded-full", holidayPaper.paper)} />
          <Text className="flex-1 text-[13px] leading-[18px] text-muted-foreground">
            {t("Public holidays in {country}", { country: countryName(country, language) })}
          </Text>
        </View>
      ) : (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push("/settings")}
          className="mt-stack min-h-[44px] flex-row items-center gap-stack active:opacity-60"
        >
          <View className={cn("h-[10px] w-[10px] rounded-full", holidayPaper.paper)} />
          <Text className="flex-1 text-[15px] leading-[20px] text-primary">
            {t("Choose your country to see public holidays")}
          </Text>
        </Pressable>
      )}
      {country && holidayLoad.failed ? (
        <LoadFailed what={t("public holidays")} onRetry={() => void holidayLoad.reload()} />
      ) : null}
      {failed ? <LoadFailed what={t("this month's plans")} onRetry={() => void reload()} /> : null}
      {own.failed ? <LoadFailed what={t("your unavailable time")} onRetry={() => void own.reload()} /> : null}
      <View className="mb-stack mt-group flex-row items-center gap-item">
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {datedDayLabel(selected)}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">
            {t("Tap an empty hour to make a plan there.")}
          </Text>
        </View>
        {sample ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Mark {day} as unavailable", { day: shortDate(selected) })}
            onPress={() => {
              setOpened(null);
              setMarking(selected);
            }}
            className="min-h-[44px] items-center justify-center rounded-full bg-secondary px-inset active:opacity-60"
          >
            <Text className="font-strong text-[15px] leading-[20px]">{t("Mark unavailable")}</Text>
          </Pressable>
        )}
      </View>
      {holidayOnSelected || weekend ? (
        <View className={cn("mb-inset gap-stack rounded-card p-inset", holidayPaper.paper)}>
          {holidayOnSelected ? (
            <View>
              <Text className="font-display text-[17px] leading-[22px] text-ink">{holidayOnSelected}</Text>
              <Text className="text-[13px] leading-[18px] text-ink">{t("Public holiday")}</Text>
            </View>
          ) : null}
          {weekend ? (
            <>
              <Text className="text-[15px] leading-[20px] text-ink">
                {t("Long weekend: {days} days off, {from} to {to}", {
                  days: weekend.days,
                  from: shortDate(weekend.from),
                  to: shortDate(weekend.to),
                })}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/create", params: { date: weekend.from } })}
                className="min-h-[44px] items-center justify-center self-start rounded-full bg-ink px-margin active:opacity-60"
              >
                <Text className="font-strong text-[15px] leading-[20px] text-white">{t("Plan the long weekend")}</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
      {compared.length > 0 && busy.failed ? (
        <LoadFailed what={t("your friends' availability")} onRetry={() => void busy.reload()} />
      ) : null}
      {compared.length > 0 && !busy.failed && busy.data ? (
        <View className="mb-inset gap-stack">
          {compared.map((id, place) => {
            const theirs = sharing.includes(id) ? sharedOnSelected(id) : undefined;
            return (
              <View key={id}>
                <View className="flex-row items-center gap-stack">
                  <View className={cn("h-[10px] w-[10px] rounded-full", friendDot(place))} />
                  <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
                    {theirs && theirs.length > 0
                      ? t("{name}'s plans", { name: firstName(id) })
                      : busyOnSelected.whole.includes(place)
                        ? t("{name} is busy all day", { name: firstName(id) })
                        : busyOnSelected.hours.some((hours) => hours.place === place)
                          ? t("{name} is busy part of the day", { name: firstName(id) })
                          : t("{name} is free", { name: firstName(id) })}
                  </Text>
                </View>
                {theirs?.map((plan, index) => (
                  <Text key={`${plan.title}-${index}`} className="ml-[18px] mt-inline text-[15px] leading-[20px]">
                    {plan.emoji} {plan.title}
                    {plan.time ? ` · ${timeLabel(plan.time)}` : ""}
                    {plan.endDate ? ` · ${t("Until {day}", { day: shortDate(plan.endDate) })}` : ""}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>
      ) : null}
      <DayTimeline
        day={selected}
        plans={dayPlans}
        blocks={ownBlocks.filter((block) => block.date === selected)}
        friendHours={
          busy.failed ? [] : busyOnSelected.hours.map((hours) => ({ ...hours, name: firstName(compared[hours.place] ?? "") }))
        }
        friendsAllDay={
          busy.failed ? [] : busyOnSelected.whole.map((place) => ({ place, name: firstName(compared[place] ?? "") }))
        }
        papers={kindPapers}
        isToday={selected === dayKey(new Date())}
        onBlock={(block) => {
          setOpened(block);
          setMarking(block.date);
        }}
      />
      {declined.length > 0 ? (
        <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
          {t("Declined")}
        </Text>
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
        data={declined}
        keyExtractor={(plan) => plan.id}
        renderItem={({ item }) => (
          // Plans the person said no to stay in sight, out of the hours and faded.
          <View className="opacity-50">
            <PlanRow plan={item} papers={item.date ? { [item.date]: paper } : undefined} />
          </View>
        )}
        ListHeaderComponent={header}
        contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}
      />
      <TabActionFab action={tabAction} />
      <UnavailableSheet
        day={marking}
        block={opened}
        onClose={closeSheet}
        onSaved={(block) => {
          own.setData([...ownBlocks, block]);
          // A repeating block falls on more days than the one it was made on: they are read again.
          if (block.repeat) void own.reload();
          closeSheet();
          toast.show({ message: t("Marked as unavailable 🌙") });
        }}
        onRemoved={(id, date) => {
          own.setData(ownBlocks.filter((block) => block.id !== id || (date !== undefined && block.date !== date)));
          closeSheet();
          toast.show({ message: t("You're available again ✅") });
        }}
      />
    </KeyboardAvoidingView>
  );
}
