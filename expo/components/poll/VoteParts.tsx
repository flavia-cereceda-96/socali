import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import type { GetPlanOutput } from "@/lib/api.gen";
import { rangeLabel, timeLabel } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { voteShare } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** "19:00 – 22:00", or the start alone. */
export const timeRange = (start: string, end: string | null | undefined) =>
  end ? `${timeLabel(start)} – ${timeLabel(end)}` : timeLabel(start);

/** Where someone is in a set of steps: one short bar per step, filled up to the current one. */
export function StepBars({ total, at }: { total: number; at: number }) {
  const t = useT();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t("Step {at} of {total}", { at: at + 1, total })}
      accessibilityValue={{ min: 1, max: total, now: at + 1 }}
      className="flex-row gap-stack"
    >
      {Array.from({ length: total }, (_, i) => (
        <View key={i} className={cn("h-[4px] flex-1 rounded-full", i <= at ? "bg-primary" : "bg-primary/20")} />
      ))}
    </View>
  );
}

/** The tick of a card: square for "tick every one", round for "just one". Decoration; the card carries the state. */
export function TickBox({ checked, round, onPaper }: { checked: boolean; round?: boolean; onPaper?: boolean }) {
  const colors = useThemeColors();
  return (
    <View
      className={cn(
        "h-[28px] w-[28px] items-center justify-center border-2",
        round ? "rounded-full" : "rounded-[8px]",
        checked ? "border-primary bg-primary" : onPaper ? "border-ink/40 bg-white" : "border-muted-foreground/50 bg-background",
      )}
    >
      {checked ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primaryForeground} /> : null}
    </View>
  );
}

/** How many people chose an option, as a bar filled by their share of everyone who voted, with the number beside it. */
export function VoteBar({ yesCount, votedCount, onPaper }: { yesCount: number; votedCount: number; onPaper?: boolean }) {
  const t = useT();
  const label = yesCount === 1 ? t("1 vote") : t("{count} votes", { count: yesCount });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: Math.max(votedCount, yesCount, 1), now: yesCount }}
      className="flex-row items-center gap-item"
    >
      <View className={cn("h-[6px] flex-1 overflow-hidden rounded-full", onPaper ? "bg-white" : "bg-primary/15")}>
        <View className="h-full rounded-full bg-primary" style={{ width: `${Math.round(voteShare(yesCount, votedCount) * 100)}%` }} />
      </View>
      <Text className={cn("min-w-[52px] text-right text-[13px] leading-[18px]", onPaper ? "text-ink" : "text-muted-foreground")}>{label}</Text>
    </View>
  );
}

/**
 * One option to vote on. The whole card is the control: a tick box for "tick every one", a round one for "just one".
 * `tone` colours a day by the person's own calendar: free in mint, busy in peach; the words say it too.
 */
export function OptionCard({
  title,
  note,
  noteTick,
  pill,
  tone = "plain",
  checked,
  round,
  yesCount,
  votedCount,
  onPress,
  onRemove,
  removeLabel,
}: {
  title: string;
  note?: string | undefined;
  /** A small tick before the note, for "You're free". */
  noteTick?: boolean;
  pill?: string | undefined;
  tone?: "plain" | "free" | "busy";
  checked: boolean;
  round?: boolean;
  /** Left out for "None of these", which has no votes to show. */
  yesCount?: number;
  votedCount?: number;
  onPress: () => void;
  onRemove?: (() => void) | undefined;
  removeLabel?: string;
}) {
  const t = useT();
  const colors = useThemeColors();
  const paper = tone !== "plain";
  const ink = paper ? "text-ink" : "";
  const votes = yesCount === undefined ? "" : yesCount === 1 ? t("1 vote") : t("{count} votes", { count: yesCount });
  return (
    <View
      className={cn(
        "rounded-card border-2",
        tone === "free" ? "bg-mint" : tone === "busy" ? "bg-peach" : checked ? "bg-primary/10" : "bg-secondary",
        checked ? "border-primary" : "border-transparent",
      )}
    >
      <Pressable
        accessibilityRole={round ? "radio" : "checkbox"}
        accessibilityState={{ checked }}
        accessibilityLabel={[title, note, pill, votes].filter(Boolean).join(", ")}
        onPress={onPress}
        className="min-h-[56px] px-inset py-item active:opacity-70"
      >
        <View className="flex-row items-center gap-item">
          <View className="flex-1 gap-inline">
            <Text className={cn("font-display text-[17px] leading-[22px]", ink)}>{title}</Text>
            {note || pill ? (
              <View className="flex-row flex-wrap items-center gap-stack">
                {note ? (
                  <View className="flex-row items-center gap-inline">
                    {noteTick ? <SymbolView {...symbolProps("checkmark")} size={12} tintColor={paper ? "#1f1640" : colors.foreground} /> : null}
                    <Text className={cn("text-[13px] leading-[18px]", ink)}>{note}</Text>
                  </View>
                ) : null}
                {pill ? (
                  <View className="rounded-full bg-white px-stack py-[2px]">
                    <Text className="text-[12px] leading-[16px] text-ink">{pill}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
          <TickBox checked={checked} round={round ?? false} onPaper={paper} />
        </View>
        {yesCount !== undefined ? (
          <View className="mt-item">
            <VoteBar yesCount={yesCount} votedCount={votedCount ?? 0} onPaper={paper} />
          </View>
        ) : null}
      </Pressable>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={removeLabel ?? t("Remove {title}", { title })}
          onPress={onRemove}
          className="min-h-[44px] justify-center px-inset active:opacity-60"
        >
          <Text className={cn("font-strong text-[13px] leading-[18px]", paper ? "text-ink" : "text-destructive")}>{t("Remove my option")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type Row = { id: string; title: string; yesCount: number; onRemove?: (() => void) | undefined };

function ResultGroup({ heading, rows, votedCount, none = 0 }: { heading: string; rows: Row[]; votedCount: number; /** How many answered "None of these". */ none?: number }) {
  const t = useT();
  const colors = useThemeColors();
  const top = Math.max(0, ...rows.map((r) => r.yesCount));
  // The most voted first; options with the same votes keep the order they are shown in.
  const sorted = rows.map((row, at) => ({ row, at })).sort((a, b) => b.row.yesCount - a.row.yesCount || a.at - b.at);
  return (
    <View className="mt-item">
      <Text className="mb-inline text-[13px] leading-[18px] text-muted-foreground">{heading}</Text>
      {sorted.map(({ row }) => {
        const label = row.yesCount === 1 ? t("1 vote") : t("{count} votes", { count: row.yesCount });
        return (
          <View key={row.id} className="min-h-[32px] flex-row items-center gap-item">
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${row.title}, ${label}`}
              accessibilityValue={{ min: 0, max: Math.max(votedCount, row.yesCount, 1), now: row.yesCount }}
              className="flex-1 flex-row items-center gap-item"
            >
              <Text className={cn("flex-1 text-[15px] leading-[20px]", top > 0 && row.yesCount === top && "font-display")} numberOfLines={2}>
                {row.title}
              </Text>
              <View className="h-[6px] flex-1 overflow-hidden rounded-full bg-primary/15">
                <View className="h-full rounded-full bg-primary" style={{ width: `${Math.round(voteShare(row.yesCount, votedCount) * 100)}%` }} />
              </View>
              <Text className={cn("min-w-[20px] text-right text-[15px] leading-[20px]", top > 0 && row.yesCount === top && "font-display")}>
                {row.yesCount}
              </Text>
            </View>
            {row.onRemove ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Remove {title}", { title: row.title })}
                onPress={row.onRemove}
                className="-my-[6px] min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
              >
                <SymbolView {...symbolProps("xmark")} size={16} tintColor={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {none > 0 ? (
        <View
          accessible
          accessibilityLabel={`${t("None of these")}, ${none === 1 ? t("1 vote") : t("{count} votes", { count: none })}`}
          className="min-h-[32px] flex-row items-center gap-item"
        >
          <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{t("None of these")}</Text>
          <Text className="min-w-[20px] text-right text-[15px] leading-[20px] text-muted-foreground">{none}</Text>
        </View>
      ) : null}
    </View>
  );
}

type PollData = Pick<GetPlanOutput, "dateOptions" | "timeOptions" | "ideas" | "poll">;

/** The votes so far, one group per question, each option with its bar and number. Names are never shown. */
export function Results({
  data,
  onRemove,
}: {
  data: PollData;
  /** Given while organisers edit the options: takes one out of the vote. */
  onRemove?: ((kind: "day" | "time" | "idea", id: string, title: string) => void) | undefined;
}) {
  const t = useT();
  const voted = data.poll?.votedCount ?? 0;
  const questions = data.poll?.questions ?? [];
  const none = data.poll?.noneCounts;
  const remover = (kind: "day" | "time" | "idea", o: { id: string; canRemove?: boolean | undefined }, title: string) =>
    onRemove && o.canRemove ? () => onRemove(kind, o.id, title) : undefined;
  return (
    <View>
      {questions.includes("day") ? (
        <ResultGroup
          heading={t("The day")}
          votedCount={voted}
          none={none?.day}
          rows={data.dateOptions.map((o) => {
            const title = rangeLabel(o.date, o.endDate ?? null);
            return { id: o.id, title, yesCount: o.yesCount, onRemove: remover("day", o, title) };
          })}
        />
      ) : null}
      {questions.includes("time") ? (
        <ResultGroup
          heading={t("The time")}
          votedCount={voted}
          none={none?.time}
          rows={(data.timeOptions ?? []).map((o) => {
            const title = timeRange(o.startTime, o.endTime);
            return { id: o.id, title, yesCount: o.yesCount, onRemove: remover("time", o, title) };
          })}
        />
      ) : null}
      {questions.includes("idea") ? (
        <ResultGroup
          heading={t("What to do")}
          votedCount={voted}
          none={none?.idea}
          rows={data.ideas.map((o) => ({ id: o.id, title: o.title, yesCount: o.yesCount, onRemove: remover("idea", o, o.title) }))}
        />
      ) : null}
    </View>
  );
}
