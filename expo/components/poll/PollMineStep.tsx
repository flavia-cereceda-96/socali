import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { rangeLabel } from "@/lib/dates";
import { tick } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { cleanIdeas, dayId, ideaId, ownVote, tickOwn, timeId, type PollDraft, type PollPart } from "@/lib/polls";

import { OptionCard, timeRange } from "./VoteParts";

/**
 * The organiser votes first, before the poll goes out: every option they put in is ticked, and they untick what
 * doesn't work for them. The vote is saved with the poll and can be changed until voting closes.
 */
export function PollMineStep({ draft, onChange }: { draft: PollDraft; onChange: (next: PollDraft) => void }) {
  const t = useT();
  const mine = ownVote(draft);
  const flip = (part: PollPart, id: string) => {
    tick();
    onChange(tickOwn(draft, part, id));
  };
  const ideas = cleanIdeas(draft.ideas);

  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {t("Which work for you?")}
      </Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {t("You vote first. You can change your vote until voting closes.")}
      </Text>

      {mine.days ? (
        <View className="mt-inset gap-stack">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {t("The day")}
          </Text>
          {draft.days.map((option, at) => (
            <OptionCard
              key={dayId(option)}
              title={rangeLabel(option.first, option.last)}
              checked={mine.days?.[at] ?? false}
              onPress={() => flip("date", dayId(option))}
            />
          ))}
        </View>
      ) : null}

      {mine.times ? (
        <View className="mt-inset gap-stack">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {t("The time")}
          </Text>
          {draft.times.map((option, at) => (
            <OptionCard
              key={timeId(option)}
              title={timeRange(option.start, option.end)}
              checked={mine.times?.[at] ?? false}
              onPress={() => flip("time", timeId(option))}
            />
          ))}
        </View>
      ) : null}

      {mine.ideas ? (
        <View className="mt-inset gap-stack">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {t("What to do")}
          </Text>
          {draft.pickOne ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{t("Pick one.")}</Text> : null}
          {ideas.map((idea, at) => (
            <OptionCard
              key={ideaId(idea)}
              title={idea}
              round={draft.pickOne}
              checked={mine.ideas?.[at] ?? false}
              onPress={() => flip("what", ideaId(idea))}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
