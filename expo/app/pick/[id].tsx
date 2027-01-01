import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { timeRange } from "@/components/poll/VoteParts";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { track } from "@/lib/analytics";
import { getPlan, setPlanFromPoll } from "@/lib/api.gen";
import { rangeLabel } from "@/lib/dates";
import { success, tick } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { knownQuestions, leaders, worksFor } from "@/lib/polls";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

type Option = { id: string; title: string; yesCount: number };

/** One question on the sheet: exactly one option is chosen. The most voted carries a label. */
function Question({
  heading,
  options,
  leadIds,
  chosen,
  onChoose,
}: {
  heading: string;
  options: Option[];
  leadIds: string[];
  chosen: string | null;
  onChoose: (id: string) => void;
}) {
  const t = useT();
  return (
    <View className="mt-inset">
      <Text accessibilityRole="header" className="mb-stack text-[13px] leading-[18px] text-muted-foreground">
        {heading}
      </Text>
      <View accessibilityRole="radiogroup" className="gap-stack">
        {options.map((o) => {
          const on = chosen === o.id;
          const lead = leadIds.includes(o.id);
          const votes = o.yesCount === 1 ? t("1 vote") : t("{count} votes", { count: o.yesCount });
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={[o.title, lead ? (leadIds.length > 1 ? t("Tied for most votes") : t("Most votes")) : null, votes].filter(Boolean).join(", ")}
              onPress={() => onChoose(o.id)}
              className={cn(
                "min-h-[52px] flex-row items-center gap-stack rounded-control border-2 px-inset py-stack active:opacity-70",
                on ? "border-primary bg-primary/10" : "border-transparent bg-secondary",
              )}
            >
              <Text className={cn("flex-1 text-[17px] leading-[22px]", on && "font-display")}>{o.title}</Text>
              {lead ? (
                <View className="rounded-full bg-mint-strong px-stack py-[3px]">
                  <Text className="text-[12px] leading-[16px] text-ink">{leadIds.length > 1 ? t("Tied") : t("Most votes")}</Text>
                </View>
              ) : null}
              <Text className="min-w-[20px] text-right text-[15px] leading-[20px]">{o.yesCount}</Text>
              <View className={cn("h-[26px] w-[26px] items-center justify-center rounded-full border-2", on ? "border-primary bg-primary" : "border-muted-foreground/50")}>
                {on ? <View className="h-[10px] w-[10px] rounded-full bg-primary-foreground" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The organiser settles the vote: one choice per question, then "Set the plan" once for all of them. */
export default function PickWinnersScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, failed, loading, reload } = useLoad(`pick-${id}`, () => getPlan({ id }));
  const [pick, setPick] = useState<{ dateId: string | null; timeId: string | null; ideaId: string | null }>({ dateId: null, timeId: null, ideaId: null });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const questions = knownQuestions(data?.poll?.questions);
  const days: Option[] = (data?.dateOptions ?? []).map((o) => ({ id: o.id, title: rangeLabel(o.date, o.endDate ?? null), yesCount: o.yesCount }));
  const times: Option[] = (data?.timeOptions ?? []).map((o) => ({ id: o.id, title: timeRange(o.startTime, o.endTime), yesCount: o.yesCount }));
  const ideas: Option[] = (data?.ideas ?? []).map((o) => ({ id: o.id, title: o.title, yesCount: o.yesCount }));
  const lead = { day: leaders(days), time: leaders(times), idea: leaders(ideas) };

  // The most voted option of each question starts chosen, once.
  const seeded = useRef(false);
  useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    setPick({ dateId: lead.day.preselect, timeId: lead.time.preselect, ideaId: lead.idea.preselect });
  }, [data]);

  const complete =
    (!questions.includes("day") || !!pick.dateId) && (!questions.includes("time") || !!pick.timeId) && (!questions.includes("idea") || ideas.length === 0 || !!pick.ideaId);
  const ballots = data?.poll?.ballots ?? [];
  const summary = [
    days.find((o) => o.id === pick.dateId)?.title,
    times.find((o) => o.id === pick.timeId)?.title,
    ideas.find((o) => o.id === pick.ideaId)?.title,
  ]
    .filter(Boolean)
    .join(", ");

  const choose = (changes: Partial<typeof pick>) => {
    tick();
    setPick({ ...pick, ...changes });
  };

  const setPlan = async () => {
    if (!complete || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const done = await setPlanFromPoll({
        id,
        ...(questions.includes("day") && pick.dateId ? { dateOptionId: pick.dateId } : {}),
        ...(questions.includes("time") && pick.timeId ? { timeOptionId: pick.timeId } : {}),
        ...(questions.includes("idea") && pick.ideaId ? { ideaId: pick.ideaId } : {}),
      });
      track("poll_plan_set", { voted_count: done.votedCount, invited_count: done.invitedCount });
      success();
      // Back on the plan, which shows that it is set.
      router.replace({ pathname: "/plan/[id]", params: { id, set: "1" } });
    } catch {
      setBusy(false);
      setProblem(t("The plan wasn't set. Check your connection and try again."));
      void reload();
    }
  };

  const open = data?.poll?.status === "open" && data.canManage;

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingTop: space.stack, paddingBottom: space.group }]}
      >
        {loading && !data ? <RowsSkeleton /> : null}
        {failed && !data ? <LoadFailed what={t("the votes")} onRetry={() => void reload()} /> : null}
        {data && !open ? (
          <Text className="mt-inset text-[17px] leading-[22px] text-muted-foreground">{t("This plan has no open vote to settle.")}</Text>
        ) : null}
        {data && open ? (
          <>
            {questions.includes("day") ? (
              <Question heading={t("The day")} options={days} leadIds={lead.day.leadIds} chosen={pick.dateId} onChoose={(dateId) => choose({ dateId })} />
            ) : null}
            {questions.includes("time") ? (
              <Question heading={t("The time")} options={times} leadIds={lead.time.leadIds} chosen={pick.timeId} onChoose={(timeId) => choose({ timeId })} />
            ) : null}
            {questions.includes("idea") && ideas.length > 0 ? (
              <Question heading={t("What to do")} options={ideas} leadIds={lead.idea.leadIds} chosen={pick.ideaId} onChoose={(ideaId) => choose({ ideaId })} />
            ) : null}
            <View accessibilityLiveRegion="polite" className="mt-inset rounded-control bg-mint px-inset py-item">
              {complete ? (
                <>
                  <Text className="font-display text-[17px] leading-[22px] text-ink">{summary}</Text>
                  <Text className="text-[13px] leading-[18px] text-ink">
                    {ballots.length > 0
                      ? t("Works for {count} of the {total} who voted. Voting closes and everyone is asked if they're going.", {
                          count: worksFor(ballots, pick),
                          total: ballots.length,
                        })
                      : t("Nobody voted yet. Voting closes and everyone is asked if they're going.")}
                  </Text>
                </>
              ) : (
                <Text className="text-[15px] leading-[20px] text-ink">{t("Choose one option for each question.")}</Text>
              )}
            </View>
            {problem ? (
              <Text accessibilityLiveRegion="polite" className="mt-inset text-[13px] leading-[18px] text-destructive">
                {problem}
              </Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      <View className="flex-row gap-stack bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
        <Button className="flex-1" variant="tinted" onPress={() => router.back()}>
          {t("Not yet")}
        </Button>
        {open ? (
          <Button
            className={cn("flex-1", !complete && "opacity-40")}
            disabled={!complete || busy}
            accessibilityState={{ disabled: !complete || busy }}
            onPress={() => void setPlan()}
          >
            {busy ? t("Saving…") : t("Set the plan")}
          </Button>
        ) : null}
      </View>
    </View>
  );
}
