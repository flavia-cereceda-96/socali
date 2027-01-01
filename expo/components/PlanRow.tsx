import { usePapers } from "@/lib/date-palette";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { Faces } from "@/components/Avatar";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { ListPlansOutput } from "@/lib/api.gen";
import { cn } from "@/lib/utils";
import { dayNumber, dayTag, pastDayLabel, shortDate, timeLabel } from "@/lib/dates";
import { useT } from "@/lib/i18n";

export type Plan = ListPlansOutput["plans"][number];

/** The day a plan falls on, as a small sticker; `paper` is its colour, the first of the person's colour set when the list sets none. */
function DayBlock({ date, paper: given }: { date: string | null; paper?: string | undefined }) {
  const first = usePapers()[0];
  const paper = given ?? first;
  const t = useT();
  return (
    <View
      className={cn("min-h-[56px] w-[52px] items-center justify-center rounded-control", paper)}
      accessibilityLabel={date ? undefined : t("Date not set yet")}
    >
      {date ? (
        <>
          <Text className="font-display text-[11px] tracking-widest text-ink">{dayTag(date)}</Text>
          <Text className="font-display text-[22px] leading-[26px] text-ink">{dayNumber(date)}</Text>
        </>
      ) : (
        <Text className="font-display text-[22px] leading-[26px] text-ink">?</Text>
      )}
    </View>
  );
}

/**
 * One plan in a list. With `onAnswer`, an invitation that still needs a reply shows its two answers; with `past`,
 * the line under the title is the full date, year included. `papers` is the list's colour for each day
 * (`dayPapers`), so plans on the same day match and different days differ.
 */
export function PlanRow({
  plan,
  onAnswer,
  past,
  papers,
}: {
  plan: Plan;
  papers?: Record<string, string>;
  past?: boolean;
  onAnswer?: (plan: Plan, status: "confirmed" | "declined") => void;
}) {
  const t = useT();
  const voting = plan.pollStatus === "open";
  const when = voting
    ? plan.pollDeadline
      ? t("Voting closes {day}", { day: shortDate(plan.pollDeadline) })
      : t("Voting is open")
    : !plan.date
    ? t("Date to be decided")
    : past
      ? pastDayLabel(plan.date)
      : plan.endDate && plan.endDate > plan.date
        ? t("Until {day}", { day: shortDate(plan.endDate) })
        : plan.time
          ? timeLabel(plan.time)
          : t("All day");
  return (
    <View className="py-stack">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${plan.title}, ${when}`}
        onPress={() => router.push(`/plan/${plan.id}`)}
        className="flex-row items-center gap-item active:opacity-60"
      >
        <DayBlock date={plan.date} paper={plan.date ? papers?.[plan.date] : undefined} />
        <View className="flex-1">
          <Text className="font-display text-[17px] leading-[22px]" numberOfLines={2}>
            {plan.title}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
            {when}
          </Text>
        </View>
        <Faces people={plan.going} />
      </Pressable>
      {onAnswer && voting ? (
        // First the group votes; "going" comes after the organiser sets the plan.
        <Button className="mt-item" accessibilityLabel={t("Vote on {title}", { title: plan.title })} onPress={() => router.push(`/vote/${plan.id}`)}>
          {t("Vote")}
        </Button>
      ) : onAnswer ? (
        <View className="mt-item flex-row gap-stack">
          <Button className="flex-1" onPress={() => onAnswer(plan, "confirmed")}>
            {t("Going")}
          </Button>
          <Button className="flex-1" variant="tinted" onPress={() => onAnswer(plan, "declined")}>
            {t("Can't go")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
