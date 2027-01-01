import { SymbolView } from "expo-symbols";
import { useEffect, useState, type ComponentProps } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { InvitePicker } from "@/components/InvitePicker";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { dayKey } from "@/lib/dates";
import { tick } from "@/lib/haptics";
import { msg, useT } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { POLL_PARTS, pollDraftProblem, pollSteps, type PollDraft, type PollDraftProblem, type PollPart } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { PollClosingStep } from "./PollClosingStep";
import { PollDaysStep } from "./PollDaysStep";
import { PollIdeasStep } from "./PollIdeasStep";
import { PollMineStep } from "./PollMineStep";
import { PollTimesStep } from "./PollTimesStep";
import { StepBars, TickBox } from "./VoteParts";

const PARTS: Record<PollPart, { icon: "calendar" | "clock" | "star"; title: string; detail: string }> = {
  date: { icon: "calendar", title: msg("The day"), detail: msg("One day or a trip") },
  time: { icon: "clock", title: msg("The time"), detail: msg("Start and end time") },
  what: { icon: "star", title: msg("What to do"), detail: msg("Dinner, bowling, a hike…") },
};

export const POLL_PROBLEMS: Record<Exclude<PollDraftProblem, null>, string> = {
  "no-parts": msg("Pick what the group should decide."),
  "few-days": msg("Add at least two days, or let friends add options."),
  "few-times": msg("Add at least two times, or let friends add options."),
  "few-ideas": msg("Add at least two ideas, or let friends add options."),
  "same-days": msg("Two of the days are the same."),
  "same-times": msg("Two of the times are the same."),
  "same-ideas": msg("Two of the ideas are the same."),
  "deadline-past": msg("The voting deadline can't be in the past."),
  "deadline-after-first-day": msg("Voting has to close by the first day you proposed."),
};

type Picker = ComponentProps<typeof InvitePicker>;

/**
 * The poll steps over the New plan screen: what to vote on, then one step per ticked part, then the closing day.
 * With a vote on the day, "Who do you want there?" comes before the calendar, which counts those friends' free days.
 * Before the closing day the organiser votes first, so the poll opens with their vote in.
 * Every change lands in the draft and the invited friends the New plan screen holds, so going back or closing loses
 * nothing and there is one list of friends.
 */
export function PollSetup({
  visible,
  draft,
  onChange,
  onClose,
  onDone,
  onRemove,
  invited,
  onInvite,
  friends,
  groups,
  groupMemberIds,
  sample,
}: {
  visible: boolean;
  draft: PollDraft;
  onChange: (next: PollDraft) => void;
  onClose: () => void;
  onDone: () => void;
  /** Given when a poll is already set up: takes it off the plan again. */
  onRemove?: (() => void) | undefined;
  /** The friends chosen on New plan: the same list, changed from either place. */
  invited: string[];
  onInvite: (ids: string[]) => void;
  friends: Picker["friends"];
  groups: Picker["groups"];
  groupMemberIds: Picker["groupMemberIds"];
  sample: boolean;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [at, setAt] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setAt(0);
      setProblem(null);
    }
  }, [visible]);

  const parts = POLL_PARTS.filter((part) => draft.parts.includes(part));
  const steps = pollSteps(draft.parts);
  const step = steps[Math.min(at, steps.length - 1)] ?? "pick";
  const last = step === "closing";

  const next = () => {
    setProblem(null);
    if (!last) {
      setAt(at + 1);
      return;
    }
    const found = pollDraftProblem(draft, dayKey(new Date()));
    if (found) {
      setProblem(t(POLL_PROBLEMS[found]));
      return;
    }
    onDone();
  };
  const back = () => {
    setProblem(null);
    if (at === 0) onClose();
    else setAt(at - 1);
  };
  // A step can be left once it has something in it; the last check counts the options.
  const canGoOn =
    step === "pick"
      ? parts.length > 0
      : step === "date"
        ? draft.days.length > 0
        : step === "time"
          ? draft.times.length > 0
          : step === "what"
            ? draft.ideas.length > 0
            : true;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={back}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
        <View style={{ paddingTop: Platform.OS === "ios" ? space.inset : insets.top + space.inset }} className="px-margin">
          <Text accessibilityRole="header" className="text-center font-display text-[17px] leading-[22px]">
            {t("Poll")}
          </Text>
          {step !== "pick" ? (
            <View className="mt-item">
              <StepBars total={steps.length - 1} at={at - 1} />
            </View>
          ) : null}
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: space.group }]}
        >
          {step === "pick" ? (
            <View>
              <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
                {t("What should the group decide?")}
              </Text>
              <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{t("Pick one, two or all three.")}</Text>
              <View className="mt-inset gap-item">
                {POLL_PARTS.map((part) => {
                  const on = draft.parts.includes(part);
                  const info = PARTS[part];
                  return (
                    <Pressable
                      key={part}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${t(info.title)}, ${t(info.detail)}`}
                      onPress={() => {
                        tick();
                        onChange({ ...draft, parts: on ? draft.parts.filter((p) => p !== part) : [...draft.parts, part] });
                      }}
                      className={cn(
                        "min-h-[76px] flex-row items-center gap-item rounded-card border-2 px-inset py-item active:opacity-70",
                        on ? "border-primary bg-primary/10" : "border-transparent bg-secondary",
                      )}
                    >
                      <SymbolView {...symbolProps(info.icon)} size={24} tintColor={colors.primary} />
                      <View className="flex-1">
                        <Text className="font-display text-[17px] leading-[22px]">{t(info.title)}</Text>
                        <Text className="text-[13px] leading-[18px] text-muted-foreground">{t(info.detail)}</Text>
                      </View>
                      <TickBox checked={on} />
                    </Pressable>
                  );
                })}
              </View>
              {onRemove ? (
                <Button className="mt-group" variant="ghost" onPress={onRemove}>
                  {t("Remove poll")}
                </Button>
              ) : null}
            </View>
          ) : step === "friends" ? (
            <View>
              <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
                {t("Who do you want there?")}
              </Text>
              <Text className="mb-inset mt-inline text-[15px] leading-[20px] text-muted-foreground">
                {t("Next you see which days most of them are free.")}
              </Text>
              {friends.length > 0 ? (
                <InvitePicker friends={friends} groups={groups} chosen={invited} onChange={onInvite} groupMemberIds={groupMemberIds} />
              ) : null}
              <Text className="mt-group text-center text-[13px] leading-[18px] text-muted-foreground">
                {t("You can also skip this and share a link later.")}
              </Text>
            </View>
          ) : step === "date" ? (
            <PollDaysStep draft={draft} onChange={onChange} invited={invited} sample={sample} />
          ) : step === "time" ? (
            <PollTimesStep draft={draft} onChange={onChange} />
          ) : step === "what" ? (
            <PollIdeasStep draft={draft} onChange={onChange} />
          ) : step === "mine" ? (
            <PollMineStep draft={draft} onChange={onChange} />
          ) : (
            <PollClosingStep draft={draft} onChange={onChange} />
          )}
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="mt-inset text-[13px] leading-[18px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </ScrollView>
        <View className="flex-row gap-stack bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
          <Button className="flex-1" variant="tinted" onPress={back}>
            {at === 0 ? t("Cancel") : t("Back")}
          </Button>
          <Button className={cn("flex-1", !canGoOn && "opacity-40")} disabled={!canGoOn} accessibilityState={{ disabled: !canGoOn }} onPress={next}>
            {last ? t("Done") : t("Next")}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
