import { View } from "react-native";

import { ChoiceChip } from "@/components/RepeatField";
import { Stepper, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useT } from "@/lib/i18n";
import { MAX_OPENS_DAYS, setCloses, setOpens, voteAsks, type VoteDraft } from "@/lib/repeat";

/**
 * On New plan, for a plan that repeats: a vote that opens before each date. The day and time stay booked; closer
 * to each date friends say whether they still work, and what to do.
 */
export function RepeatVoteBox({ draft, hasTime, onChange }: { draft: VoteDraft; hasTime: boolean; onChange: (next: VoteDraft) => void }) {
  const t = useT();
  const asks = voteAsks(draft, hasTime);
  const nothing = !asks.day && !asks.time && !asks.what;
  const days = (count: number) => (count === 1 ? t("1 day before") : t("{count} days before", { count }));
  return (
    <View className="rounded-card bg-primary/10 p-inset">
      <Toggle
        label={t("Open a vote before each date")}
        detail={t("The day and time stay booked. Closer to each date, friends vote on whether they still work and what to do.")}
        value={draft.on}
        onChange={(on) => onChange({ ...draft, on })}
      />
      {draft.on ? (
        <View className="mt-item gap-item">
          <View>
            <Text className="mb-stack font-strong text-[13px] leading-[18px]">{t("Friends vote on")}</Text>
            <View className="flex-row flex-wrap gap-stack">
              <ChoiceChip multi label={t("The day")} on={draft.day} onPress={() => onChange({ ...draft, day: !draft.day })} />
              <ChoiceChip
                multi
                label={t("The time")}
                on={asks.time}
                disabled={!hasTime}
                onPress={() => onChange({ ...draft, time: !draft.time })}
              />
              <ChoiceChip multi label={t("What to do")} on={draft.what} onPress={() => onChange({ ...draft, what: !draft.what })} />
            </View>
            {!hasTime ? (
              <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{t("Set a time above to put it to a vote.")}</Text>
            ) : null}
            {nothing ? (
              <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
                {t("Choose at least one thing to vote on.")}
              </Text>
            ) : (
              <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
                {t("The booked day and time are the first options. Friends can add their own, and their ideas for what to do.")}
              </Text>
            )}
          </View>
          <Stepper
            label={t("Voting opens")}
            value={draft.opens}
            min={1}
            max={MAX_OPENS_DAYS}
            format={days}
            onChange={(opens) => onChange(setOpens(draft, opens))}
          />
          <Stepper
            label={t("Voting closes")}
            value={draft.closes}
            min={0}
            max={Math.max(0, draft.opens - 1)}
            format={(count) => (count === 0 ? t("On the day itself") : days(count))}
            onChange={(closes) => onChange(setCloses(draft, closes))}
          />
        </View>
      ) : null}
    </View>
  );
}
