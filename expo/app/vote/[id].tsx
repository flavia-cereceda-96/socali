import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, Toggle } from "@/components/native";
import { OptionCard, StepBars, timeRange } from "@/components/poll/VoteParts";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { track, trackRsvp } from "@/lib/analytics";
import { ApiError, addPollOption, getPlan, listPlans, removePollOption, respondToPlan, sendPlanVotes } from "@/lib/api.gen";
import { addDays, dayKey, parseDay, planDays, rangeLabel, shortDate } from "@/lib/dates";
import { success, tick } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import {
  MAX_DAY_OPTIONS,
  MAX_IDEA_LENGTH,
  MAX_IDEAS,
  MAX_TIME_OPTIONS,
  answeredQuestions,
  busyOn,
  clock,
  knownQuestions,
  tickNone,
  tickOption,
  type Answer,
  type Question,
} from "@/lib/polls";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

const EMPTY: Answer = { ids: [], none: false };

/**
 * Voting on a plan: one question per screen, every choice kept on the phone, and all of it sent once with
 * "Send votes". A vote never says someone is going; that comes after the organiser sets the plan.
 */
export default function VoteScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<Question, Answer>>({ day: EMPTY, time: EMPTY, idea: EMPTY });
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The small form under a question for adding one's own option.
  const [adding, setAdding] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [newDay, setNewDay] = useState(() => addDays(new Date(), 7));
  const [newSeveral, setNewSeveral] = useState(false);
  const [newLast, setNewLast] = useState(() => addDays(new Date(), 8));
  const [newStart, setNewStart] = useState(() => new Date(2000, 0, 1, 18, 0));
  const [newEnds, setNewEnds] = useState(false);
  const [newEnd, setNewEnd] = useState(() => new Date(2000, 0, 1, 20, 0));
  const [newIdea, setNewIdea] = useState("");

  const { data, failed, loading, reload } = useLoad(`vote-${id}`, async () => {
    const plan = await getPlan({ id });
    const days = plan.dateOptions.flatMap((o) => planDays(o.date, o.endDate ?? null)).sort();
    const first = days[0];
    const last = days[days.length - 1];
    // The caller's own plans on the proposed days say whether they're free. Not knowing never stops the vote.
    const mine = first && last ? await listPlans({ from: first, to: last }).catch(() => ({ plans: [] })) : { plans: [] };
    return { plan, mine: mine.plans.filter((p) => p.isMine || p.myStatus === "confirmed") };
  });

  // The choices start from the votes already sent, once.
  const seeded = useRef(false);
  useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    const voted = data.plan.poll?.iVoted ?? false;
    // A question they skipped last time stays empty; one they answered without a tick was "None of these".
    const skipped = data.plan.poll?.myMissing ?? [];
    const start = (which: Question, options: { id: string; myVote: string | null }[]): Answer => {
      const ids = options.filter((o) => o.myVote === "yes").map((o) => o.id);
      return { ids, none: voted && ids.length === 0 && !skipped.includes(which) };
    };
    setAnswers({ day: start("day", data.plan.dateOptions), time: start("time", data.plan.timeOptions ?? []), idea: start("idea", data.plan.ideas) });
    // Coming back to finish: start at the first question still open.
    const firstOpen = knownQuestions(data.plan.poll?.questions).findIndex((q) => skipped.includes(q));
    if (firstOpen > 0) setAt(firstOpen);
  }, [data]);

  const detail = data?.plan;
  const poll = detail?.poll;
  const questions = knownQuestions(poll?.questions);
  const question = questions[Math.min(at, Math.max(questions.length - 1, 0))];
  const open = poll?.status === "open" && !poll.closed;
  const lastStep = at >= questions.length - 1;
  const pickOne = question === "idea" && (poll?.ideasPickOne ?? false);
  const voted = poll?.votedCount ?? 0;

  const leave = () => {
    if (from === "plan" && router.canGoBack()) router.back();
    else router.replace(`/plan/${id}`);
  };

  const set = (which: Question, next: Answer) => {
    tick();
    setAnswers((all) => ({ ...all, [which]: next }));
  };

  const send = async () => {
    if (!detail || sending) return;
    setSending(true);
    setProblem(null);
    try {
      const sent = await sendPlanVotes({
        id,
        // Only options that are still there are sent; an organiser may have removed one meanwhile.
        dateIds: answers.day.ids.filter((x) => detail.dateOptions.some((o) => o.id === x)),
        timeIds: answers.time.ids.filter((x) => (detail.timeOptions ?? []).some((o) => o.id === x)),
        ideaIds: answers.idea.ids.filter((x) => detail.ideas.some((o) => o.id === x)),
        answered: answeredQuestions(questions, answers),
      });
      track("poll_voted", { is_first_vote: sent.firstVote });
      success();
      toast.show({ message: sent.firstVote ? t("Your votes are in 🗳️") : t("Your votes are changed 🗳️") });
      leave();
    } catch (error) {
      setSending(false);
      if (error instanceof ApiError && error.status === 409) {
        toast.show({ message: t("Voting has closed ⏳") });
        void reload();
        return;
      }
      // The choices stay on screen, ready to send again.
      setProblem(t("Your votes weren't sent. Check your connection and try again."));
    }
  };

  const cantMakeIt = async () => {
    try {
      trackRsvp(await respondToPlan({ id, status: "declined" }));
      toast.show({ message: t("Got it, you can't make it 👋") });
      leave();
    } catch {
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  const add = async () => {
    if (!question || addBusy) return;
    setAddBusy(true);
    setProblem(null);
    try {
      const { optionId } = await addPollOption(
        question === "day"
          ? { id, kind: "day", date: dayKey(newDay), ...(newSeveral && dayKey(newLast) > dayKey(newDay) ? { endDate: dayKey(newLast) } : {}) }
          : question === "time"
            ? { id, kind: "time", time: clock(newStart), ...(newEnds ? { endTime: clock(newEnd) } : {}) }
            : { id, kind: "idea", title: newIdea.trim() },
      );
      // What someone adds works for them: it comes ticked.
      setAnswers((all) => ({ ...all, [question]: tickOption(all[question], optionId, pickOne) }));
      setAdding(false);
      setNewIdea("");
      await reload();
    } catch (error) {
      setProblem(
        error instanceof ApiError && error.status === 409
          ? t("That option couldn't be added. It may already be there, or the vote is full.")
          : t("That didn't go through. Try again. 😕"),
      );
    } finally {
      setAddBusy(false);
    }
  };

  const removeMine = async (kind: Question, optionId: string) => {
    try {
      await removePollOption({ id, kind, optionId });
      setAnswers((all) => ({ ...all, [kind]: { ...all[kind], ids: all[kind].ids.filter((x) => x !== optionId) } }));
      await reload();
    } catch {
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  const count = question === "day" ? (detail?.dateOptions.length ?? 0) : question === "time" ? (detail?.timeOptions?.length ?? 0) : (detail?.ideas.length ?? 0);
  const limit = question === "day" ? MAX_DAY_OPTIONS : question === "time" ? MAX_TIME_OPTIONS : MAX_IDEAS;
  const list = question === "day" ? detail?.dateOptions : question === "time" ? detail?.timeOptions : detail?.ideas;
  const alreadyAdded = (list ?? []).some((o) => o.addedBy === "me");
  const canAdd = !!detail && open && count < limit && (detail.canManage || ((poll?.guestsCanAdd ?? false) && !alreadyAdded));
  const answer = question ? answers[question] : EMPTY;

  const body = !detail ? null : !open || questions.length === 0 || !question ? (
    <View className="gap-item">
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {poll?.status === "set" ? t("The plan is set") : t("Voting is closed")}
      </Text>
      <Text className="text-[17px] leading-[22px] text-muted-foreground">
        {poll?.status === "set"
          ? t("Open the plan to say if you're going.")
          : t("Voting is closed. {name} is picking the plan.", { name: detail.organiser.name })}
      </Text>
    </View>
  ) : (
    <View>
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {question === "day" ? t("Which days work for you?") : question === "time" ? t("What time works for you?") : t("What should we do?")}
      </Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {pickOne ? t("Pick the one you like best.") : question === "idea" ? t("Pick as many as you like.") : t("Tick every one that works.")}
      </Text>
      <View accessibilityRole={pickOne ? "radiogroup" : undefined} className="mt-inset gap-item">
        {question === "day"
          ? detail.dateOptions.map((o) => {
              const busy = busyOn(planDays(o.date, o.endDate ?? null), data?.mine ?? [], id);
              return (
                <OptionCard
                  key={o.id}
                  title={rangeLabel(o.date, o.endDate ?? null)}
                  tone={busy ? "busy" : "free"}
                  noteTick={!busy}
                  note={
                    busy
                      ? busy.time
                        ? t("Busy {time}, {plan}", { time: timeRange(busy.time, busy.endTime), plan: busy.title })
                        : t("Busy, {plan}", { plan: busy.title })
                      : t("You're free")
                  }
                  pill={
                    o.friendsFree === undefined
                      ? undefined
                      : o.friendsFree === 1
                        ? t("1 friend free")
                        : t("{count} friends free", { count: o.friendsFree })
                  }
                  checked={answer.ids.includes(o.id)}
                  yesCount={o.yesCount}
                  votedCount={voted}
                  onPress={() => set("day", tickOption(answers.day, o.id))}
                  onRemove={o.canRemove && o.addedBy === "me" ? () => void removeMine("day", o.id) : undefined}
                />
              );
            })
          : question === "time"
            ? (detail.timeOptions ?? []).map((o) => (
                <OptionCard
                  key={o.id}
                  title={timeRange(o.startTime, o.endTime)}
                  checked={answer.ids.includes(o.id)}
                  yesCount={o.yesCount}
                  votedCount={voted}
                  onPress={() => set("time", tickOption(answers.time, o.id))}
                  onRemove={o.canRemove && o.addedBy === "me" ? () => void removeMine("time", o.id) : undefined}
                />
              ))
            : detail.ideas.map((o) => (
                <OptionCard
                  key={o.id}
                  title={o.title}
                  round={pickOne}
                  checked={answer.ids.includes(o.id)}
                  yesCount={o.yesCount}
                  votedCount={voted}
                  onPress={() => set("idea", tickOption(answers.idea, o.id, pickOne))}
                  onRemove={o.canRemove && o.addedBy === "me" ? () => void removeMine("idea", o.id) : undefined}
                />
              ))}
        <OptionCard title={t("None of these")} round={pickOne} checked={answer.none} onPress={() => set(question, tickNone(answer))} />
      </View>

      {canAdd && !adding ? (
        <Button className="mt-item" variant="tinted" onPress={() => setAdding(true)}>
          {question === "day" ? t("+ Add a day") : question === "time" ? t("+ Add a time") : t("+ Add an idea")}
        </Button>
      ) : null}
      {canAdd && adding ? (
        <View className="mt-item gap-stack rounded-card bg-secondary p-inset">
          {question === "day" ? (
            <>
              <DateField
                label={newSeveral ? t("First day") : t("Day")}
                value={newDay}
                onChange={(next) => {
                  setNewDay(next);
                  if (dayKey(newLast) <= dayKey(next)) setNewLast(addDays(next, 1));
                }}
              />
              <Toggle label={t("More than one day")} value={newSeveral} onChange={setNewSeveral} />
              {newSeveral ? <DateField label={t("Last day")} value={newLast} onChange={setNewLast} /> : null}
            </>
          ) : question === "time" ? (
            <>
              <DateField label={t("Starts")} mode="time" value={newStart} onChange={setNewStart} />
              <Toggle label={t("Set an end time")} value={newEnds} onChange={setNewEnds} />
              {newEnds ? <DateField label={t("Ends")} mode="time" value={newEnd} onChange={setNewEnd} /> : null}
            </>
          ) : (
            <Input
              value={newIdea}
              onChangeText={setNewIdea}
              accessibilityLabel={t("Add an idea")}
              placeholder={t("Picnic in the park")}
              maxLength={MAX_IDEA_LENGTH}
              returnKeyType="done"
            />
          )}
          <View className="flex-row gap-stack">
            <Button className="flex-1" variant="tinted" onPress={() => setAdding(false)}>
              {t("Cancel")}
            </Button>
            <Button
              className={cn("flex-1", question === "idea" && !newIdea.trim() && "opacity-40")}
              disabled={addBusy || (question === "idea" && !newIdea.trim())}
              onPress={() => void add()}
            >
              {addBusy ? t("Saving…") : t("Add")}
            </Button>
          </View>
        </View>
      ) : null}

      {at === 0 && !detail.plan.isMine && detail.plan.myStatus !== "declined" ? (
        <Button className="mt-group" variant="ghost" onPress={() => void cantMakeIt()}>
          {t("Can't make it at all")}
        </Button>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: space.group }]}
      >
        {open && questions.length > 1 ? (
          <View className="mb-inset">
            <StepBars total={questions.length} at={at} />
          </View>
        ) : null}
        {loading && !data ? <RowsSkeleton /> : null}
        {failed && !data ? <LoadFailed what={t("the vote")} onRetry={() => void reload()} /> : null}
        {detail && poll?.deadline && open ? (
          <Text className="mb-stack text-[13px] leading-[18px] text-muted-foreground">
            {t("{plan} · voting closes {day}", { plan: detail.plan.title, day: shortDate(poll.deadline) })}
          </Text>
        ) : null}
        {body}
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[13px] leading-[18px] text-destructive">
            {problem}
          </Text>
        ) : null}
      </ScrollView>
      <View className="flex-row gap-stack bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
        <Button
          className="flex-1"
          variant="tinted"
          onPress={() => {
            setProblem(null);
            setAdding(false);
            if (at === 0 || !open) leave();
            else setAt(at - 1);
          }}
        >
          {at === 0 || !open ? t("Cancel") : t("Back")}
        </Button>
        {detail && open && question ? (
          <Button
            className="flex-1"
            disabled={sending}
            onPress={() => {
              setProblem(null);
              setAdding(false);
              if (lastStep) void send();
              else setAt(at + 1);
            }}
          >
            {lastStep ? (sending ? t("Sending…") : t("Send votes")) : t("Next")}
          </Button>
        ) : detail ? (
          <Button className="flex-1" onPress={leave}>
            {t("Open the plan")}
          </Button>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
