import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { listHolidays } from "@/lib/api.gen";
import { addDays, dayKey } from "@/lib/dates";
import { showStart, startSteps, type StartFacts, type StartStep } from "@/lib/getting-started";
import { useHolidayCountry } from "@/lib/holiday-country";
import { longWeekendsBetween } from "@/lib/holidays";
import { msg, useT } from "@/lib/i18n";
import { SAMPLE_HOLIDAY_COUNTRY, sampleHolidays, useSampleData } from "@/lib/sample-data";
import { symbolProps } from "@/lib/symbols";
import { useLoad } from "@/lib/useLoad";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const COPY: Record<StartStep["id"], { label: string; detail: string; to: "/edit-profile" | "/friends" | "/create" | "/calendar" }> = {
  photo: { label: msg("Add a profile photo"), detail: msg("So friends recognize you."), to: "/edit-profile" },
  friends: { label: msg("Find your friends"), detail: msg("Search by name or username."), to: "/friends" },
  plan: { label: msg("Make your first plan"), detail: msg("Pick a day and invite people."), to: "/create" },
  holidays: { label: msg("See your long weekends"), detail: msg("Public holidays are on your calendar."), to: "/calendar" },
};

const key = (userId: string) => `cali.startHidden.${userId}`;
const seenKey = (userId: string) => `cali.longWeekendsSeen.${userId}`;

/**
 * The first steps of a new account, on Home: each one opens where it is done and ticks off on its own. It leaves
 * once all are done, or when the person hides it (remembered on this phone, per account).
 */
export function GettingStarted({ userId, facts }: { userId: string; facts: Omit<StartFacts, "seenLongWeekends"> }) {
  const t = useT();
  const colors = useThemeColors();
  const toast = useToast();
  // Hidden until the saved answer is read, so it never flashes for someone who dismissed it.
  const [hidden, setHidden] = useState(true);
  const [seenLongWeekends, setSeenLongWeekends] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([AsyncStorage.getItem(key(userId)), AsyncStorage.getItem(seenKey(userId))])
      .then(([hide, seen]) => {
        if (!live) return;
        setSeenLongWeekends(seen === "1");
        setHidden(hide === "1");
      })
      .catch(() => live && setHidden(false));
    return () => {
      live = false;
    };
  }, [userId]);

  // How many long weekends the coming twelve months hold where the person lives: the reason to open the calendar.
  const sample = useSampleData();
  const ownCountry = useHolidayCountry();
  const country = sample ? SAMPLE_HOLIDAY_COUNTRY : ownCountry;
  const { data: longWeekends } = useLoad(`start-long-weekends-${country}${sample ? "-sample" : ""}`, async () => {
    if (!country) return null;
    const now = new Date();
    const years = [now.getFullYear(), now.getFullYear() + 1];
    const lists = sample
      ? years.map(sampleHolidays)
      : await Promise.all(years.map(async (year) => (await listHolidays({ country, year })).holidays));
    const days = new Set(lists.flat().map((holiday) => holiday.date));
    return longWeekendsBetween(days, dayKey(now), dayKey(addDays(now, 364))).length;
  });
  const holidayDetail = !country
    ? t("Choose your country on the calendar to see them.")
    : longWeekends === 1
      ? t("You have 1 long weekend in the next 12 months.")
      : longWeekends
        ? t("You have {count} long weekends in the next 12 months.", { count: longWeekends })
        : t(COPY.holidays.detail);

  const steps = startSteps({ ...facts, seenLongWeekends });
  if (!showStart(steps, hidden)) return null;
  const done = steps.filter((step) => step.done).length;

  const hide = () => {
    setHidden(true);
    void AsyncStorage.setItem(key(userId), "1").catch(() => undefined);
    toast.show({
      message: t("Getting started is hidden"),
      action: {
        label: t("Undo"),
        onPress: () => {
          setHidden(false);
          void AsyncStorage.removeItem(key(userId)).catch(() => undefined);
        },
      },
    });
  };

  return (
    <View className="mt-group">
      <View className="flex-row items-center gap-item">
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {t("Get started")}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">
            {t("{done} of {total} done", { done, total: steps.length })}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Hide getting started")}
          onPress={hide}
          className="min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
        >
          <Text className="text-[15px] leading-[20px] text-primary">{t("Hide")}</Text>
        </Pressable>
      </View>
      <View className="mt-stack">
        {steps.map((step, i) => {
          const copy = COPY[step.id];
          return (
            <View key={step.id}>
              {i > 0 ? <View className="ml-[40px] h-hairline bg-border" /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={step.done ? t("{step}, done", { step: t(copy.label) }) : t(copy.label)}
                disabled={step.done}
                onPress={() => {
                  // Looking is the step: it ticks off once the person has a country and opens the calendar.
                  if (step.id === "holidays" && country) {
                    setSeenLongWeekends(true);
                    void AsyncStorage.setItem(seenKey(userId), "1").catch(() => undefined);
                  }
                  router.push(copy.to);
                }}
                className="min-h-[60px] flex-row items-center gap-item active:opacity-60"
              >
                {step.done ? (
                  <SymbolView {...symbolProps("checkmark.circle.fill", { android: "check_circle" })} size={28} tintColor={colors.primary} />
                ) : (
                  <View className="h-[28px] w-[28px] items-center justify-center">
                    <View className="h-[22px] w-[22px] rounded-full border-[1.5px] border-muted-foreground" />
                  </View>
                )}
                <View className="flex-1">
                  <Text
                    className={cn("text-[17px] leading-[22px]", step.done && "text-muted-foreground")}
                    style={step.done ? { textDecorationLine: "line-through" } : undefined}
                  >
                    {t(copy.label)}
                  </Text>
                  {step.done ? null : (
                    <Text className="text-[13px] leading-[18px] text-muted-foreground">{step.id === "holidays" ? holidayDetail : t(copy.detail)}</Text>
                  )}
                </View>
                {step.done ? null : (
                  <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
