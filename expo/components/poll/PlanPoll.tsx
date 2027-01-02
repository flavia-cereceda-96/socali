import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Faces } from "@/components/Avatar";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listPlans, type GetPlanOutput } from "@/lib/api.gen";
import { planDays, shortDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { Translate } from "@/lib/i18n-core";
import { busyOn, knownQuestions, type Question } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

import { Results } from "./VoteParts";

type Detail = GetPlanOutput;

const QUESTION_WORDS: Record<Question, (t: Translate) => string> = {
  day: (t) => t("the day"),
  time: (t) => t("the time"),
  idea: (t) => t("what to do"),
};

/** "A, B and C". */
const listed = (t: Translate, items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : t("{list} and {last}", { list: items.slice(0, -1).join(", "), last: items[items.length - 1] ?? "" });

/** A dark button on a sticker paper, and its quiet partner. */
function PaperButton({ children, quiet, white, ...props }: { children: string; quiet?: boolean; white?: boolean; onPress: () => void; disabled?: boolean; className?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      className={cn(
        "min-h-[48px] items-center justify-center rounded-control px-inset py-stack",
        quiet ? "active:opacity-60" : white ? "bg-white active:opacity-80" : "bg-ink active:opacity-80",
        props.disabled && "opacity-50",
        props.className,
      )}
    >
      <Text className={cn("text-center font-display text-[16px] leading-[22px]", quiet || white ? "text-ink" : "text-white")}>{children}</Text>
    </Pressable>
  );
}

/**
 * The poll on a plan's page, by phase. While voting is open: the ask to vote, the votes so far, or the organiser's
 * overview. Once the plan is set: the question "are you going?". Nobody is asked if they're going before that.
 */
export function PlanPoll({
  id,
  data,
  justSet,
  nudging,
  linkBusy,
  onDecline,
  onAnswer,
  onNudgeAll,
  onShare,
  onRemoveOption,
}: {
  id: string;
  data: Detail;
  /** The organiser set the plan a moment ago. */
  justSet: boolean;
  nudging: boolean;
  linkBusy: boolean;
  onDecline: () => void;
  onAnswer: (status: "confirmed" | "declined") => void;
  onNudgeAll: () => void;
  onShare: (kind: "vote" | "set") => void;
  onRemoveOption: (kind: Question, optionId: string, title: string) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const poll = data.poll;
  const plan = data.plan;
  const set = poll?.status === "set";
  // Once set, whether the caller has something else on that day. Not knowing just leaves the sentence out.
  const { data: mine } = useLoad(`plan-poll-free-${id}-${set ? plan.date : "open"}`, async () =>
    set && plan.date && !plan.isMine && plan.myStatus === "pending"
      ? (await listPlans({ from: plan.date, to: plan.endDate ?? plan.date })).plans.filter((p) => p.isMine || p.myStatus === "confirmed")
      : null,
  );
  if (!poll?.status) return null;

  const questions = knownQuestions(poll.questions);
  const voted = poll.votedCount ?? 0;
  const people = poll.peopleCount ?? 0;
  const progress = t("{voted} of {people} voted", { voted, people });
  const goVote = () => router.push({ pathname: "/vote/[id]", params: { id, from: "plan" } });
  const organiser = data.organiser.name;

  if (set) {
    if (data.canManage) {
      return justSet ? (
        <View accessibilityLiveRegion="polite" className="mt-group rounded-card bg-mint p-inset">
          <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-ink">
            {t("It's set!")}
          </Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-ink">
            {t("Voting is closed. Everyone got the date and can now say if they're going.")}
          </Text>
          <Button className="mt-item" disabled={linkBusy} onPress={() => onShare("set")}>
            {t("Share it with the group chat")}
          </Button>
        </View>
      ) : null;
    }
    if (plan.myStatus !== "pending") return null;
    const my = poll.myVotes;
    const votedLine = my?.day && my.time ? t("You voted for this day and time.") : my?.day ? t("You voted for this day.") : my?.time ? t("You voted for this time.") : null;
    const free = mine && plan.date ? !busyOn(planDays(plan.date, plan.endDate), mine, id) : false;
    return (
      <View className="mt-group rounded-card bg-lime p-inset">
        <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-ink">
          {t("The date is set. Are you going?")}
        </Text>
        {votedLine || free ? (
          <Text className="mt-inline text-[15px] leading-[20px] text-ink">{[votedLine, free ? t("You're free that day.") : null].filter(Boolean).join(" ")}</Text>
        ) : null}
        <View className="mt-item flex-row gap-stack">
          <PaperButton className="flex-1" onPress={() => onAnswer("confirmed")}>
            {t("Going")}
          </PaperButton>
          <PaperButton className="flex-1" white onPress={() => onAnswer("declined")}>
            {t("Can't go")}
          </PaperButton>
        </View>
      </View>
    );
  }

  const closed = poll.closed;
  const about = (which: readonly string[]) => listed(t, knownQuestions(which).map((q) => QUESTION_WORDS[q](t)));
  // Questions the caller passed without an answer when they voted.
  const mineLeft = closed ? [] : knownQuestions(poll.myMissing);
  const partial = poll.partialCount ?? 0;
  const soFar = (
    <View className="mt-group">
      <View className="flex-row items-center gap-item">
        <Text accessibilityRole="header" className="flex-1 font-display text-[17px] leading-[22px]">
          {data.canManage ? t("Votes so far") : t("So far")}
        </Text>
        {data.canManage && [...data.dateOptions, ...(data.timeOptions ?? []), ...data.ideas].some((o) => o.canRemove) ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing(!editing)}
            className="-my-[11px] min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
          >
            <Text className="font-strong text-[15px] leading-[20px] text-primary">{editing ? t("Done") : t("Edit options")}</Text>
          </Pressable>
        ) : (
          <Text className="text-[13px] leading-[18px] text-muted-foreground">{progress}</Text>
        )}
      </View>
      <Results data={data} onRemove={editing ? onRemoveOption : undefined} />
      {partial > 0 && !data.canManage ? (
        <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
          {partial === 1 ? t("1 person still has a question left.") : t("{count} people still have questions left.", { count: partial })}
        </Text>
      ) : null}
    </View>
  );

  if (data.canManage) {
    const missing = poll.missing ?? [];
    const names = listed(t, missing.map((p) => p.name));
    return (
      <View>
        <View className="mt-group rounded-card bg-primary/10 p-inset">
          <View className="flex-row items-center gap-item">
            <Text accessibilityRole="header" className="flex-1 font-display text-[19px] leading-[24px]">
              {progress}
            </Text>
            <Faces people={poll.voters ?? []} />
          </View>
          <Text className="mt-stack text-[15px] leading-[20px]">
            {closed
              ? t("Voting is closed. Pick the winners to set the plan.")
              : missing.length === 0
                ? people > 0
                  ? partial > 0
                    ? t("Everyone has voted, but not on everything.")
                    : t("Everyone has voted.")
                  : t("Nobody is on the plan yet. Share the link or invite friends.")
                : [
                    t("Waiting for {names}.", { names }),
                    poll.nextReminder ? t("Cali reminds them on {day}.", { day: shortDate(poll.nextReminder) }) : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
          </Text>
          {closed
            ? null
            : (poll.partialVoters ?? []).map((v) => (
                <Text key={v.name} className="mt-inline text-[15px] leading-[20px]">
                  {t("{name} hasn't voted on {about} yet.", { name: v.name, about: about(v.missing) })}
                </Text>
              ))}
          <View className="mt-item flex-row gap-stack">
            {missing.length > 0 && !closed ? (
              <Button className="flex-1" disabled={nudging} onPress={onNudgeAll}>
                {missing.length === 1 ? t("Nudge {name}", { name: missing[0]?.name ?? "" }) : t("Nudge all {count}", { count: missing.length })}
              </Button>
            ) : null}
            <Button className="flex-1 bg-background active:bg-background/80" variant="tinted" disabled={linkBusy} onPress={() => onShare("vote")}>
              {t("Share link")}
            </Button>
          </View>
        </View>
        {soFar}
        <View className="mt-inset gap-stack">
          <PaperButton onPress={() => router.push({ pathname: "/pick/[id]", params: { id } })}>{t("Pick the winners")}</PaperButton>
          {closed ? null : (
            <Button variant="tinted" onPress={goVote}>
              {mineLeft.length > 0 ? t("Finish my vote") : poll.iVoted ? t("Change my votes") : t("Add my vote")}
            </Button>
          )}
        </View>
      </View>
    );
  }

  if (closed) {
    return (
      <View>
        <View accessibilityLiveRegion="polite" className="mt-group rounded-card bg-secondary p-inset">
          <Text className="font-display text-[17px] leading-[22px]">{t("Voting is closed. {name} is picking the plan.", { name: organiser })}</Text>
        </View>
        {soFar}
      </View>
    );
  }

  if (plan.myStatus === "declined") {
    return (
      <View className="mt-group rounded-card bg-secondary p-inset">
        <Text className="font-display text-[17px] leading-[22px]">{t("You said you can't make it.")}</Text>
        <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{t("Changed your mind? Your vote brings you back in.")}</Text>
        <Button className="mt-item" onPress={goVote}>
          {t("Vote after all")}
        </Button>
      </View>
    );
  }

  if (poll.iVoted && mineLeft.length > 0) {
    return (
      <View>
        <View className="mt-group rounded-card bg-lime p-inset">
          <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-ink">
            {t("You still have a vote to give")}
          </Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-ink">
            {[t("You haven't voted on {about} yet.", { about: about(mineLeft) }), poll.deadline ? t("Closes {day}.", { day: shortDate(poll.deadline) }) : null]
              .filter(Boolean)
              .join(" ")}
          </Text>
          <View className="mt-item">
            <PaperButton onPress={goVote}>{t("Finish voting")}</PaperButton>
          </View>
        </View>
        {soFar}
      </View>
    );
  }

  if (poll.iVoted) {
    return (
      <View>
        <View className="mt-group rounded-card bg-mint p-inset">
          <View className="flex-row items-center gap-stack">
            <SymbolView {...symbolProps("checkmark")} size={16} tintColor="#1f1640" />
            <Text accessibilityRole="header" className="flex-1 font-display text-[17px] leading-[22px] text-ink">
              {t("Your votes are in")}
            </Text>
          </View>
          <Text className="mt-inline text-[15px] leading-[20px] text-ink">
            {t("When voting closes and {name} sets the plan, you say if you're going.", { name: organiser })}
          </Text>
        </View>
        {soFar}
        <Button className="mt-inset" variant="tinted" onPress={goVote}>
          {t("Change my votes")}
        </Button>
      </View>
    );
  }

  const asked = about(questions);
  return (
    <View>
      <View className="mt-group rounded-card bg-lime p-inset">
        <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-ink">
          {t("Your vote is needed")}
        </Text>
        <Text className="mt-inline text-[15px] leading-[20px] text-ink">
          {[
            questions.length === 1 ? t("1 quick question: {about}.", { about: asked }) : t("{count} quick questions: {about}.", { count: questions.length, about: asked }),
            poll.deadline ? t("Closes {day}.", { day: shortDate(poll.deadline) }) : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </Text>
        <View className="mt-item gap-inline">
          <PaperButton onPress={goVote}>{t("Vote now")}</PaperButton>
          <PaperButton quiet onPress={onDecline}>
            {t("Can't make it at all")}
          </PaperButton>
        </View>
      </View>
      <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
        {t("Who's voted")}
      </Text>
      <View className="flex-row items-center gap-item">
        <Faces people={poll.voters ?? []} />
        <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{progress}</Text>
      </View>
    </View>
  );
}
